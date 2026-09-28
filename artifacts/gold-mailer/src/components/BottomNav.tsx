import { Link, useLocation } from "wouter";
import {
  Compass,
  ArrowDownCircle,
  Home,
  ArrowUpCircle,
  ClipboardList,
  Layers,
  User,
} from "lucide-react";

export function BottomNav() {
  const [location] = useLocation();
  const loc = location || "";

  const isActive = (path: string) => {
    if (path === "/dashboard") return loc === "/dashboard";
    return loc.startsWith(path);
  };

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-[#0a0a0a]/95 backdrop-blur-md border-t border-[#262626] md:hidden px-1 py-1.5 safe-area-pb">
      <div className="flex items-center justify-around max-w-lg mx-auto relative px-0.5">
        {/* Left 1: Discover Links */}
        <Link
          href="/discover"
          className={`flex flex-col items-center justify-center min-w-[38px] py-1 transition-colors cursor-pointer ${
            isActive("/discover") ? "text-[#00ff88]" : "text-[#888888] hover:text-white"
          }`}
        >
          <Compass size={18} className={isActive("/discover") ? "text-[#00ff88]" : ""} />
          <span className="text-[9px] font-bold tracking-tight mt-0.5 leading-none">Discover</span>
        </Link>

        {/* Left 2: Deposit */}
        <Link
          href="/deposit"
          className={`flex flex-col items-center justify-center min-w-[38px] py-1 transition-colors cursor-pointer ${
            isActive("/deposit") ? "text-[#00ff88]" : "text-[#888888] hover:text-white"
          }`}
        >
          <ArrowDownCircle size={18} className={isActive("/deposit") ? "text-[#00ff88]" : ""} />
          <span className="text-[9px] font-bold tracking-tight mt-0.5 leading-none">Deposit</span>
        </Link>

        {/* Left 3: Surveys */}
        <Link
          href="/surveys"
          className={`flex flex-col items-center justify-center min-w-[38px] py-1 transition-colors cursor-pointer ${
            isActive("/surveys") || isActive("/dashboard/surveys") ? "text-[#00ff88]" : "text-[#888888] hover:text-white"
          }`}
        >
          <Layers size={18} className={isActive("/surveys") || isActive("/dashboard/surveys") ? "text-[#00ff88]" : ""} />
          <span className="text-[9px] font-bold tracking-tight mt-0.5 leading-none">Surveys</span>
        </Link>

        {/* Center: BIG RAISED HOME / DASHBOARD BUTTON */}
        <div className="flex flex-col items-center -mt-5">
          <Link
            href="/dashboard"
            className="flex items-center justify-center w-12 h-12 rounded-full bg-[#00ff88] text-black shadow-lg shadow-[#00ff88]/30 hover:scale-105 active:scale-95 transition-all border-4 border-[#0a0a0a] cursor-pointer"
            aria-label="Dashboard Home"
          >
            <Home size={22} strokeWidth={2.5} />
          </Link>
          <span
            className={`text-[9px] font-black tracking-tight mt-0.5 leading-none ${
              isActive("/dashboard") ? "text-[#00ff88]" : "text-white"
            }`}
          >
            Home
          </span>
        </div>

        {/* Right 1: Withdraw */}
        <Link
          href="/withdraw"
          className={`flex flex-col items-center justify-center min-w-[38px] py-1 transition-colors cursor-pointer ${
            isActive("/withdraw") ? "text-[#00ff88]" : "text-[#888888] hover:text-white"
          }`}
        >
          <ArrowUpCircle size={18} className={isActive("/withdraw") ? "text-[#00ff88]" : ""} />
          <span className="text-[9px] font-bold tracking-tight mt-0.5 leading-none">Withdraw</span>
        </Link>

        {/* Right 2: Tasks */}
        <Link
          href="/tasks"
          className={`flex flex-col items-center justify-center min-w-[38px] py-1 transition-colors cursor-pointer ${
            isActive("/tasks") ? "text-[#00ff88]" : "text-[#888888] hover:text-white"
          }`}
        >
          <ClipboardList size={18} className={isActive("/tasks") ? "text-[#00ff88]" : ""} />
          <span className="text-[9px] font-bold tracking-tight mt-0.5 leading-none">Tasks</span>
        </Link>

        {/* Right 3: Profile */}
        <Link
          href="/profile"
          className={`flex flex-col items-center justify-center min-w-[38px] py-1 transition-colors cursor-pointer ${
            isActive("/profile") || isActive("/settings") ? "text-[#00ff88]" : "text-[#888888] hover:text-white"
          }`}
        >
          <User size={18} className={isActive("/profile") || isActive("/settings") ? "text-[#00ff88]" : ""} />
          <span className="text-[9px] font-bold tracking-tight mt-0.5 leading-none">Profile</span>
        </Link>
      </div>
    </nav>
  );
}
