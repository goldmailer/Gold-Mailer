import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowDownCircle,
  Home,
  ArrowUpCircle,
  ClipboardList,
  Layers,
  User,
  List,
  BarChart3,
} from "lucide-react";

type AccountMode = "earning" | "advertising";

function readAccountMode(): AccountMode {
  try {
    const saved = localStorage.getItem("tasknest_dashboard_mode");
    if (saved === "advertising" || saved === "earning") return saved;
  } catch {}
  return "earning";
}

export function BottomNav() {
  const [location] = useLocation();
  const loc = location || "";
  const [accountMode, setAccountMode] = useState<AccountMode>(readAccountMode);

  useEffect(() => {
    setAccountMode(readAccountMode());
  }, [loc]);

  useEffect(() => {
    const onModeEvent = (e: any) => {
      const next = e?.detail;
      if (next === "advertising" || next === "earning") {
        setAccountMode(next);
      } else {
        setAccountMode(readAccountMode());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === "tasknest_dashboard_mode") {
        setAccountMode(readAccountMode());
      }
    };
    window.addEventListener("tasknest-dashboard-mode-change", onModeEvent);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("tasknest-dashboard-mode-change", onModeEvent);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const isActive = (path: string) => {
    if (path === "/dashboard") return loc === "/dashboard";
    return loc.startsWith(path);
  };

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-[#0a0a0a]/95 backdrop-blur-md border-t border-[#262626] md:hidden px-1 py-1.5 safe-area-pb">
      <div className="grid grid-cols-5 items-center max-w-lg mx-auto relative px-1">
        {accountMode === "advertising" ? (
          <>
            {/* Advertising Left 1: Profile */}
            <Link
              href="/profile"
              className={`flex flex-col items-center justify-center py-1 transition-colors cursor-pointer ${
                isActive("/profile") || isActive("/settings")
                  ? "text-[#00ff88]"
                  : "text-[#888888] hover:text-white"
              }`}
            >
              <User
                size={18}
                className={isActive("/profile") || isActive("/settings") ? "text-[#00ff88]" : ""}
              />
              <span className="text-[10px] font-bold tracking-tight mt-0.5 leading-none">
                Profile
              </span>
            </Link>

            {/* Advertising Left 2: Analysis */}
            <Link
              href="/analysis"
              className={`flex flex-col items-center justify-center py-1 transition-colors cursor-pointer ${
                isActive("/analysis") ? "text-[#00ff88]" : "text-[#888888] hover:text-white"
              }`}
            >
              <BarChart3 size={18} className={isActive("/analysis") ? "text-[#00ff88]" : ""} />
              <span className="text-[10px] font-bold tracking-tight mt-0.5 leading-none">
                Analysis
              </span>
            </Link>

            {/* Center: Home (stays in middle in both accounts) */}
            <div className="flex flex-col items-center -mt-5">
              <Link
                href="/dashboard"
                className="flex items-center justify-center w-12 h-12 rounded-full bg-[#00ff88] text-black shadow-lg shadow-[#00ff88]/30 hover:scale-105 active:scale-95 transition-all border-4 border-[#0a0a0a] cursor-pointer"
                aria-label="Dashboard Home"
              >
                <Home size={22} strokeWidth={2.5} />
              </Link>
              <span
                className={`text-[10px] font-black tracking-tight mt-0.5 leading-none ${
                  isActive("/dashboard") ? "text-[#00ff88]" : "text-white"
                }`}
              >
                Home
              </span>
            </div>

            {/* Advertising Right 1: Deposit */}
            <Link
              href="/deposit"
              className={`flex flex-col items-center justify-center py-1 transition-colors cursor-pointer ${
                isActive("/deposit") ? "text-[#00ff88]" : "text-[#888888] hover:text-white"
              }`}
            >
              <ArrowDownCircle size={18} className={isActive("/deposit") ? "text-[#00ff88]" : ""} />
              <span className="text-[10px] font-bold tracking-tight mt-0.5 leading-none">
                Deposit
              </span>
            </Link>

            {/* Advertising Right 2: Transaction */}
            <Link
              href="/transactions"
              className={`flex flex-col items-center justify-center py-1 transition-colors cursor-pointer ${
                isActive("/transactions") || isActive("/wallet")
                  ? "text-[#00ff88]"
                  : "text-[#888888] hover:text-white"
              }`}
            >
              <List
                size={18}
                className={
                  isActive("/transactions") || isActive("/wallet") ? "text-[#00ff88]" : ""
                }
              />
              <span className="text-[10px] font-bold tracking-tight mt-0.5 leading-none">
                Transaction
              </span>
            </Link>
          </>
        ) : (
          <>
            {/* Earnings Left 1: Withdraw */}
            <Link
              href="/withdraw"
              className={`flex flex-col items-center justify-center py-1 transition-colors cursor-pointer ${
                isActive("/withdraw") ? "text-[#00ff88]" : "text-[#888888] hover:text-white"
              }`}
            >
              <ArrowUpCircle size={18} className={isActive("/withdraw") ? "text-[#00ff88]" : ""} />
              <span className="text-[10px] font-bold tracking-tight mt-0.5 leading-none">
                Withdraw
              </span>
            </Link>

            {/* Earnings Left 2: Profile */}
            <Link
              href="/profile"
              className={`flex flex-col items-center justify-center py-1 transition-colors cursor-pointer ${
                isActive("/profile") || isActive("/settings")
                  ? "text-[#00ff88]"
                  : "text-[#888888] hover:text-white"
              }`}
            >
              <User
                size={18}
                className={isActive("/profile") || isActive("/settings") ? "text-[#00ff88]" : ""}
              />
              <span className="text-[10px] font-bold tracking-tight mt-0.5 leading-none">
                Profile
              </span>
            </Link>

            {/* Center: Home (stays in middle in both accounts) */}
            <div className="flex flex-col items-center -mt-5">
              <Link
                href="/dashboard"
                className="flex items-center justify-center w-12 h-12 rounded-full bg-[#00ff88] text-black shadow-lg shadow-[#00ff88]/30 hover:scale-105 active:scale-95 transition-all border-4 border-[#0a0a0a] cursor-pointer"
                aria-label="Dashboard Home"
              >
                <Home size={22} strokeWidth={2.5} />
              </Link>
              <span
                className={`text-[10px] font-black tracking-tight mt-0.5 leading-none ${
                  isActive("/dashboard") ? "text-[#00ff88]" : "text-white"
                }`}
              >
                Home
              </span>
            </div>

            {/* Earnings Right 1: Tasks */}
            <Link
              href="/tasks"
              className={`flex flex-col items-center justify-center py-1 transition-colors cursor-pointer ${
                isActive("/tasks") || isActive("/microjobs")
                  ? "text-[#00ff88]"
                  : "text-[#888888] hover:text-white"
              }`}
            >
              <ClipboardList
                size={18}
                className={isActive("/tasks") || isActive("/microjobs") ? "text-[#00ff88]" : ""}
              />
              <span className="text-[10px] font-bold tracking-tight mt-0.5 leading-none">
                Tasks
              </span>
            </Link>

            {/* Earnings Right 2: Survey */}
            <Link
              href="/surveys"
              className={`flex flex-col items-center justify-center py-1 transition-colors cursor-pointer ${
                isActive("/surveys") || isActive("/dashboard/surveys")
                  ? "text-[#00ff88]"
                  : "text-[#888888] hover:text-white"
              }`}
            >
              <Layers
                size={18}
                className={
                  isActive("/surveys") || isActive("/dashboard/surveys") ? "text-[#00ff88]" : ""
                }
              />
              <span className="text-[10px] font-bold tracking-tight mt-0.5 leading-none">
                Survey
              </span>
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}
