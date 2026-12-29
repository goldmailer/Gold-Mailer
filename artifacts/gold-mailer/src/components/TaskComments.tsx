import { useState, useEffect } from "react";
import { MessageSquare, Send, User as UserIcon, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

interface TaskCommentItem {
  id: number;
  taskId: number;
  userId: number;
  authorName: string;
  authorAvatar?: string | null;
  content: string;
  createdAt: string;
}

interface TaskCommentsProps {
  taskId: number;
  initialCount?: number;
}

export function TaskComments({ taskId, initialCount = 0 }: TaskCommentsProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [comments, setComments] = useState<TaskCommentItem[]>([]);
  const [commentCount, setCommentCount] = useState(initialCount);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newComment, setNewComment] = useState("");

  const getHeaders = () => {
    const token =
      localStorage.getItem("token") ||
      localStorage.getItem("adminToken") ||
      localStorage.getItem("authToken") ||
      "";
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const loadComments = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/marketplace/tasks/${taskId}/comments`, {
        credentials: "include",
        headers: getHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setComments(Array.isArray(data) ? data : []);
        setCommentCount(Array.isArray(data) ? data.length : 0);
      }
    } catch {
      // silently handle
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadComments();
    }
  }, [isOpen, taskId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !user) return;

    setSubmitting(true);
    try {
      const res = await fetch(`/api/marketplace/tasks/${taskId}/comments`, {
        method: "POST",
        credentials: "include",
        headers: getHeaders(),
        body: JSON.stringify({ content: newComment.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to post comment");

      setComments((prev) => [data, ...prev]);
      setCommentCount((prev) => prev + 1);
      setNewComment("");
      toast({ title: "Comment Added", description: "Your comment was posted." });
    } catch (err: any) {
      toast({
        title: "Comment Failed",
        description: err.message || "Could not post comment.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full">
      {/* Toggle button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors py-1 px-2 rounded-lg hover:bg-white/5"
      >
        <MessageSquare size={13} />
        <span>{commentCount > 0 ? `${commentCount} Comments` : "Comments"}</span>
      </button>

      {/* Expanded Comments Section */}
      {isOpen && (
        <div className="mt-3 pt-3 border-t border-border space-y-3 animate-in fade-in duration-150">
          {/* Post Comment Input */}
          {user ? (
            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                type="text"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Write a comment or ask a question..."
                className="flex-1 bg-muted border border-border rounded-xl px-3 py-2 text-xs text-foreground placeholder-zinc-500 focus:outline-none focus:border-primary"
                maxLength={300}
              />
              <button
                type="submit"
                disabled={submitting || !newComment.trim()}
                className="bg-primary hover:bg-sky-600 disabled:opacity-40 text-primary-foreground px-3.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center shrink-0 cursor-pointer"
              >
                {submitting ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
              </button>
            </form>
          ) : (
            <p className="text-[11px] text-muted-foreground italic">Sign in to leave a comment.</p>
          )}

          {/* List of comments */}
          {loading ? (
            <div className="flex items-center justify-center py-4 text-muted-foreground text-xs">
              <Loader2 size={14} className="animate-spin mr-2" /> Loading comments...
            </div>
          ) : comments.length === 0 ? (
            <p className="text-[11px] text-muted-foreground py-1">No comments yet. Be the first to discuss this!</p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {comments.map((c) => (
                <div key={c.id} className="bg-muted rounded-xl p-2.5 border border-border text-xs">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-bold text-foreground flex items-center gap-1.5">
                      {c.authorAvatar ? (
                        <img src={c.authorAvatar} alt="" className="w-4 h-4 rounded-full object-cover" />
                      ) : (
                        <span className="w-4 h-4 rounded-full bg-zinc-700 flex items-center justify-center text-[9px] text-foreground">
                          <UserIcon size={9} />
                        </span>
                      )}
                      {c.authorName}
                    </span>
                    <span className="text-muted-foreground text-[10px]">
                      {new Date(c.createdAt).toLocaleDateString([], { month: "short", day: "numeric" })}
                    </span>
                  </div>
                  <p className="text-foreground leading-relaxed text-xs break-words">{c.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default TaskComments;
