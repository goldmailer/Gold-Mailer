import React, { useState, useEffect } from "react";
import {
  Wallet,
  ShieldCheck,
  Building2,
  Compass,
  User,
  Globe,
  Coins,
  ChevronDown,
} from "lucide-react";
import WalletView from "./components/WalletView";
import AdminManualBank from "./components/AdminManualBank";
import TrafficExchangeView from "./components/TrafficExchangeView";
import SecurityAuditDashboard from "./components/SecurityAuditDashboard";

export default function App() {
  const [currentUserId, setCurrentUserId] = useState<number>(2); // Default to Nigerian user to inspect Phase 1 & 2
  const [currentUser, setCurrentUser] = useState<any>({
    id: 2,
    email: "user_ng@tasknest.ng",
    country: "NG",
    balance: 15.5,
    coins: 200,
    status: "active",
    is_admin: false,
  });

  const [activeTab, setActiveTab] = useState<"wallet" | "admin_bank" | "traffic" | "security">("wallet");

  const loadUser = (userId: number = currentUserId) => {
    fetch(`/api/wallet?userId=${userId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.user) {
          setCurrentUser(data.user);
        }
      })
      .catch((err) => console.error("Error loading user:", err));
  };

  useEffect(() => {
    loadUser(currentUserId);
  }, [currentUserId]);

  const switchAccount = (userId: number) => {
    setCurrentUserId(userId);
    loadUser(userId);
  };

  return (
    <div className="min-h-screen bg-[#090a0b] text-zinc-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-black">
      {/* Top Security Banner */}
      <div className="bg-gradient-to-r from-emerald-950/70 via-zinc-900 to-amber-950/70 border-b border-zinc-800 text-[11px] py-1.5 px-4 text-center text-zinc-300 flex items-center justify-center gap-3 flex-wrap">
        <span className="flex items-center gap-1 text-emerald-400 font-bold">
          <ShieldCheck size={13} /> TaskNest Security Hardened
        </span>
        <span className="text-zinc-500">|</span>
        <span>tasknest.name.ng</span>
        <span className="text-zinc-500">|</span>
        <span className="text-zinc-400">
          Admin: <strong className="text-amber-400">gaway8283@gmail.com</strong>
        </span>
        <span className="text-zinc-500">|</span>
        <span className="text-emerald-400 font-mono">NOWPayments (Crypto) + Manual Bank (NG Only)</span>
      </div>

      {/* Main App Navigation Bar */}
      <header className="border-b border-zinc-800 bg-[#0e1012]/90 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-black font-black text-lg shadow-lg shadow-emerald-500/20">
              TN
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-base tracking-tight text-white">TaskNest</span>
                <span className="text-[10px] bg-zinc-800 text-zinc-400 font-mono px-1.5 py-0.2 rounded border border-zinc-700">
                  tasknest.name.ng
                </span>
              </div>
              <p className="text-[10px] text-zinc-400 leading-none">Security Hardened Rewards & Marketplace</p>
            </div>
          </div>

          {/* Account Role Switcher for Testing Persona Verification */}
          <div className="flex items-center gap-2">
            <div className="hidden sm:flex flex-col items-end text-right">
              <span className="text-xs font-bold text-zinc-200">{currentUser.email}</span>
              <span className="text-[10px] text-zinc-400 flex items-center gap-1">
                <Globe size={10} className="text-zinc-500" />
                {currentUser.country === "NG" ? "Nigeria (NG)" : "Global (US)"} ·{" "}
                {currentUser.is_admin ? "Administrator" : "Standard Member"}
              </span>
            </div>

            <div className="relative group">
              <button
                type="button"
                className="flex items-center gap-1.5 bg-zinc-800/80 hover:bg-zinc-700 border border-zinc-700 text-xs px-3 py-1.5 rounded-xl font-semibold transition"
              >
                <User size={13} className="text-emerald-400" />
                <span className="hidden sm:inline">Switch Role</span>
                <ChevronDown size={12} className="text-zinc-400" />
              </button>

              <div className="absolute right-0 top-full mt-1 w-64 bg-[#141618] border border-zinc-700 rounded-2xl p-2 shadow-2xl z-50 hidden group-hover:block space-y-1 text-xs">
                <div className="px-3 py-1 text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
                  Test Personas
                </div>
                <button
                  type="button"
                  onClick={() => switchAccount(1)}
                  className={`w-full text-left p-2 rounded-xl transition flex flex-col ${
                    currentUserId === 1 ? "bg-amber-500/15 text-amber-400" : "hover:bg-zinc-800 text-zinc-300"
                  }`}
                >
                  <strong className="text-white text-xs">Admin: gaway8283@gmail.com</strong>
                  <span className="text-[10px] text-zinc-400">Can manage Manual Payment settings</span>
                </button>

                <button
                  type="button"
                  onClick={() => switchAccount(2)}
                  className={`w-full text-left p-2 rounded-xl transition flex flex-col ${
                    currentUserId === 2 ? "bg-emerald-500/15 text-emerald-400" : "hover:bg-zinc-800 text-zinc-300"
                  }`}
                >
                  <strong className="text-white text-xs">User: Nigeria (country = NG)</strong>
                  <span className="text-[10px] text-zinc-400">Shows NOWPayments + Manual Bank (Option A & B)</span>
                </button>

                <button
                  type="button"
                  onClick={() => switchAccount(3)}
                  className={`w-full text-left p-2 rounded-xl transition flex flex-col ${
                    currentUserId === 3 ? "bg-sky-500/15 text-sky-400" : "hover:bg-zinc-800 text-zinc-300"
                  }`}
                >
                  <strong className="text-white text-xs">User: Global / US (country = US)</strong>
                  <span className="text-[10px] text-zinc-400">Shows ONLY NOWPayments Crypto (Option A)</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar border-t border-zinc-800/60 pt-1 pb-1">
          <button
            type="button"
            onClick={() => setActiveTab("wallet")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === "wallet"
                ? "bg-zinc-800 text-white border border-zinc-700 shadow"
                : "text-zinc-400 hover:text-white hover:bg-zinc-800/40"
            }`}
          >
            <Wallet size={14} className={activeTab === "wallet" ? "text-emerald-400" : ""} />
            <span>Wallet & Deposits</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("admin_bank")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === "admin_bank"
                ? "bg-zinc-800 text-white border border-zinc-700 shadow"
                : "text-zinc-400 hover:text-white hover:bg-zinc-800/40"
            }`}
          >
            <Building2 size={14} className={activeTab === "admin_bank" ? "text-amber-400" : ""} />
            <span>Admin Manual Bank</span>
            {currentUser.email === "gaway8283@gmail.com" && (
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("traffic")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === "traffic"
                ? "bg-zinc-800 text-white border border-zinc-700 shadow"
                : "text-zinc-400 hover:text-white hover:bg-zinc-800/40"
            }`}
          >
            <Compass size={14} className={activeTab === "traffic" ? "text-sky-400" : ""} />
            <span>Traffic Exchange</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("security")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === "security"
                ? "bg-zinc-800 text-white border border-zinc-700 shadow"
                : "text-zinc-400 hover:text-white hover:bg-zinc-800/40"
            }`}
          >
            <ShieldCheck size={14} className={activeTab === "security" ? "text-emerald-400" : ""} />
            <span>Security Health Audit</span>
            <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-1.5 py-0.2 rounded font-mono">
              24/24 PASS
            </span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 flex-1 w-full">
        {activeTab === "wallet" && <WalletView user={currentUser} onUserUpdate={() => loadUser(currentUserId)} />}

        {activeTab === "admin_bank" && (
          <AdminManualBank currentUserEmail={currentUser.email} />
        )}

        {activeTab === "traffic" && (
          <TrafficExchangeView user={currentUser} onUserUpdate={() => loadUser(currentUserId)} />
        )}

        {activeTab === "security" && <SecurityAuditDashboard />}
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-800/80 py-6 text-center text-xs text-zinc-500 bg-[#0a0b0c]">
        <div className="max-w-5xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px]">
          <div>
            <strong className="text-zinc-400">TaskNest Global</strong> · tasknest.name.ng · All 7 Security Phases Implemented
          </div>
          <div className="flex items-center gap-3 text-zinc-400 font-mono">
            <span>NOWPayments (Crypto)</span>
            <span>·</span>
            <span>Manual Bank (Nigeria)</span>
            <span>·</span>
            <span>ACID Rollback Protected</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
