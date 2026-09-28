import { Link, useLocation } from "wouter";
import {
  Compass,
  ArrowDownCircle,
  Home,
  ArrowUpCircle,
  ClipboardList,
  Layers,
} from "lucide-react";

export function BottomNav() {
  const [location] = useLocation();

  const isActive = (path: string) => {
    if (path === "/dashboard") return location === "/dashboard";
    return location.startsWith(path);
  };

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-[#0a0a0a]/95 backdrop-blur-md border-t border-[#262626] md:hidden px-2 py-1.5 safe-area-pb">
      <div className="flex items-center justify-around max-w-lg mx-auto relative px-1">
        {/* Left 1: Discover Links */}
        <Link
          href="/discover"
          className={`flex flex-col items-center justify-center min-w-[50px] py-1 transition-colors cursor-pointer ${
            isActive("/discover") ? "text-[#00ff88]" : "text-[#888888] hover:text-white"
          }`}
        >
          <Compass size={20} className={isActive("/discover") ? "text-[#00ff88]" : ""} />
          <span className="text-[10px] font-bold tracking-tight mt-1 leading-none">Discover</span>
        </Link>

        {/* Left 2: Deposit */}
        <Link
          href="/deposit"
          className={`flex flex-col items-center justify-center min-w-[50px] py-1 transition-colors cursor-pointer ${
            isActive("/deposit") ? "text-[#00ff88]" : "text-[#888888] hover:text-white"
          }`}
        >
          <ArrowDownCircle size={20} className={isActive("/deposit") ? "text-[#00ff88]" : ""} />
          <span className="text-[10px] font-bold tracking-tight mt-1 leading-none">Deposit</span>
        </Link>

        {/* Center: BIG RAISED HOME / DASHBOARD BUTTON */}
        <div className="flex flex-col items-center -mt-6">
          <Link
            href="/dashboard"
            className="flex items-center justify-center w-14 h-14 rounded-full bg-[#00ff88] text-black shadow-lg shadow-[#00ff88]/30 hover:scale-105 active:scale-95 transition-all border-4 border-[#0a0a0a] cursor-pointer"
            aria-label="Dashboard Home"
          >
            <Home size={26} strokeWidth={2.5} />
          </Link>
          <span
            className={`text-[10px] font-black tracking-tight mt-0.5 leading-none ${
              isActive("/dashboard") ? "text-[#00ff88]" : "text-white"
            }`}
          >
            Dashboard
          </span>
        </div>

        {/* Right 1: Withdraw */}
        <Link
          href="/withdraw"
          className={`flex flex-col items-center justify-center min-w-[50px] py-1 transition-colors cursor-pointer ${
            isActive("/withdraw") ? "text-[#00ff88]" : "text-[#888888] hover:text-white"
          }`}
        >
          <ArrowUpCircle size={20} className={isActive("/withdraw") ? "text-[#00ff88]" : ""} />
          <span className="text-[10px] font-bold tracking-tight mt-1 leading-none">Withdraw</span>
        </Link>

        {/* Right 2: Tasks */}
        <Link
          href="/tasks"
          className={`flex flex-col items-center justify-center min-w-[50px] py-1 transition-colors cursor-pointer ${
            isActive("/tasks") ? "text-[#00ff88]" : "text-[#888888] hover:text-white"
          }`}
        >
          <ClipboardList size={20} className={isActive("/tasks") ? "text-[#00ff88]" : ""} />
          <span className="text-[10px] font-bold tracking-tight mt-1 leading-none">Tasks</span>
        </Link>

        {/* Right 3: Surveys */}
        <Link
          href="/surveys"
          className={`flex flex-col items-center justify-center min-w-[50px] py-1 transition-colors cursor-pointer ${
            isActive("/surveys") || isActive("/dashboard/surveys") ? "text-[#00ff88]" : "text-[#888888] hover:text-white"
          }`}
        >
          <Layers size={20} className={isActive("/surveys") || isActive("/dashboard/surveys") ? "text-[#00ff88]" : ""} />
          <span className="text-[10px] font-bold tracking-tight mt-1 leading-none">Surveys</span>
        </Link>
      </div>
    </nav>
  );
}
