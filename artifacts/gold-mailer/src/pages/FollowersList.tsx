import React, { useEffect, useState } from "react";
import { Link, useRoute } from "wouter";
import { UserCheck, UserPlus } from "lucide-react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { useAuth } from "@/contexts/AuthContext";
import { pgFetch } from "@/lib/paygigs-api";

export default function FollowersList({ mode }: { mode: "followers" | "following" }) {
  const { user } = useAuth();
  const [, p1] = useRoute("/profile/:id/followers");
  const [, p2] = useRoute("/profile/:id/following");
  const targetUserId = Number(p1?.id || p2?.id || user?.id || 0);

  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!targetUserId) {
      setLoading(false);
      return;
    }
    pgFetch(`/api/users/${targetUserId}/${mode}`)
      .then((d) => setList(d.users || []))
      .catch(() => setList([]))
      .finally(() => setLoading(false));
  }, [targetUserId, mode]);

  const toggleFollow = async (targetId: number, currentlyFollowing: boolean) => {
    try {
      await pgFetch(currentlyFollowing ? "/api/user/unfollow" : "/api/user/follow", {
        method: "POST",
        body: JSON.stringify({ targetUserId: targetId }),
      });
      setList((prev) =>
        prev.map((item) =>
          item.id === targetId ? { ...item, isFollowing: !currentlyFollowing } : item
        )
      );
    } catch {}
  };

  return (
    <DashboardLayout
      title={mode === "followers" ? "Followers" : "Following"}
      subtitle="Real PayGigs members connected with this profile"
    >
      <div className="flex gap-2 mb-4">
        <Link href="/followers" className={`rounded-lg px-3 py-1.5 text-xs font-bold ${mode === "followers" ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>
          Followers
        </Link>
        <Link href="/following" className={`rounded-lg px-3 py-1.5 text-xs font-bold ${mode === "following" ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>
          Following
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => <div key={i} className="pg-card h-20 animate-pulse bg-muted/60" />)}
        </div>
      ) : list.length === 0 ? (
        <div className="pg-card p-8 text-center text-xs text-muted-foreground">
          {mode === "followers" ? "No followers yet." : "Not following anyone yet."}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {list.map((person) => (
            <div key={person.id} className="pg-card p-3.5 flex items-center justify-between gap-3">
              <Link
                href={person.freelancerSlug ? `/freelancers/${person.freelancerSlug}` : `/profile/${person.id}`}
                className="flex items-center gap-2.5 min-w-0"
              >
                {person.avatarUrl ? (
                  <img src={person.avatarUrl} alt={person.name} className="h-10 w-10 rounded-full object-cover border border-border shrink-0" />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-bold text-primary">
                    {(person.name || "U").charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{person.name}</div>
                  <div className="text-[11px] text-muted-foreground truncate">
                    {person.freelancerTitle || person.accountType}
                  </div>
                </div>
              </Link>
              {user && user.id !== person.id && (
                <button
                  type="button"
                  onClick={() => toggleFollow(person.id, person.isFollowing)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold shrink-0 ${
                    person.isFollowing ? "border-primary bg-secondary text-primary" : "border-border hover:bg-muted"
                  }`}
                >
                  {person.isFollowing ? <UserCheck className="h-3 w-3" /> : <UserPlus className="h-3 w-3" />}
                  {person.isFollowing ? "Following" : "Follow"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
