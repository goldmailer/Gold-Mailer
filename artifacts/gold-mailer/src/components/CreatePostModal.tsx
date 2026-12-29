import { X, CheckCircle2, Zap, Briefcase, ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import { useLocation } from "wouter";

interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CreatePostModal({ isOpen, onClose }: CreatePostModalProps) {
  const [, setLocation] = useLocation();

  if (!isOpen) return null;

  const handleSelect = (path: string) => {
    onClose();
    setLocation(path);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-card border border-[#27272a] p-6 sm:p-7 shadow-2xl space-y-6 relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 text-muted-foreground hover:text-foreground p-1 rounded-full hover:bg-white/10 transition-colors"
        >
          <X size={20} />
        </button>

        {/* Header */}
        <div className="text-center space-y-1.5 pt-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/30 text-primary text-xs font-bold mb-1">
            <Sparkles size={12} /> Choose Post Category
          </div>
          <h2 className="text-2xl font-black text-foreground tracking-tight">Create a New Campaign</h2>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            Select the type of job you want PayGigs earners to complete. Tasks and Microjobs are handled separately.
          </p>
        </div>

        {/* 2 Options Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Option 1: Tasks */}
          <div
            onClick={() => handleSelect("/post-task")}
            className="group relative rounded-2xl bg-gradient-to-b from-[#18181b] to-[#121212] border border-[#27272a] hover:border-primary/60 p-5 cursor-pointer transition-all hover:scale-[1.02] shadow-lg flex flex-col justify-between text-left"
          >
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center text-primary group-hover:bg-primary/20 transition-colors">
                <Briefcase size={22} />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-base font-bold text-foreground group-hover:text-primary transition-colors">
                    Post a Task
                  </h3>
                  <span className="text-[10px] uppercase font-black bg-primary/20 text-primary px-1.5 py-0.5 rounded">
                    Full
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                  Higher engagement tasks like app installs, surveys, site signups, and custom proofs.
                </p>
              </div>

              <ul className="text-[11px] text-muted-foreground space-y-1 pt-1">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 size={12} className="text-primary" /> Detailed proof submission
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 size={12} className="text-primary" /> Appears in /tasks feed
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 size={12} className="text-primary" /> Custom or Admin pricing
                </li>
              </ul>
            </div>

            <div className="mt-5 pt-3 border-t border-[#27272a] flex items-center justify-between text-xs font-bold text-primary">
              <span>Create Task</span>
              <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
            </div>
          </div>

          {/* Option 2: Microjobs */}
          <div
            onClick={() => handleSelect("/post-microjob")}
            className="group relative rounded-2xl bg-gradient-to-b from-[#18181b] to-[#121212] border border-[#27272a] hover:border-amber-400/60 p-5 cursor-pointer transition-all hover:scale-[1.02] shadow-lg flex flex-col justify-between text-left"
          >
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center text-amber-400 group-hover:bg-amber-400/20 transition-colors">
                <Zap size={22} />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-base font-bold text-foreground group-hover:text-amber-400 transition-colors">
                    Post a Microjob
                  </h3>
                  <span className="text-[10px] uppercase font-black bg-amber-400/20 text-amber-300 px-1.5 py-0.5 rounded">
                    Fast
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                  Quick-fire social tasks: Instagram follow, TikTok like, YouTube subscribe, Twitter repost.
                </p>
              </div>

              <ul className="text-[11px] text-muted-foreground space-y-1 pt-1">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 size={12} className="text-amber-400" /> AI auto-verification capable
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 size={12} className="text-amber-400" /> Appears in /microjobs feed
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 size={12} className="text-amber-400" /> Instant worker completion
                </li>
              </ul>
            </div>

            <div className="mt-5 pt-3 border-t border-[#27272a] flex items-center justify-between text-xs font-bold text-amber-400">
              <span>Create Microjob</span>
              <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
            </div>
          </div>
        </div>

        <div className="text-center pt-1">
          <p className="text-[11px] text-muted-foreground">
            Funds will be allocated directly from your Advertising Balance.
          </p>
        </div>
      </div>
    </div>
  );
}

export default CreatePostModal;
