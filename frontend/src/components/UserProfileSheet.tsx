import React, { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { api } from "../api";
import type { UserProfile } from "../types";
import { Avatar } from "./UI/Avatar";
import { Badge } from "./UI/Badge";
import { Skeleton } from "./UI/Skeleton";

export function UserProfileSheet(props: {
  isOpen: boolean;
  userId: number | null;
  onClose: () => void;
  onViewRoom: (roomId: number) => void;
  onJumpToRoom?: (roomId: number) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeRoomLabel = useMemo(() => {
    if (!profile?.active_room) return "Not in any room";
    return `Currently in: ${profile.active_room.RoomName} (${profile.active_room.ZoneName})`;
  }, [profile]);

  const fetchProfile = async (uid: number) => {
    setLoading(true);
    setError(null);
    try {
      const p = await api.users.profile(uid);
      setProfile(p as UserProfile);
    } catch (e) {
      setError((e as Error).message || "Failed to load profile");
      setProfile(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!props.isOpen || props.userId == null) return;
    void fetchProfile(props.userId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.isOpen, props.userId]);

  // Close on Escape
  useEffect(() => {
    if (!props.isOpen) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") props.onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [props.isOpen, props.onClose]);

  return (
    <AnimatePresence>
      {props.isOpen && (
        <motion.div
          key="profile-sheet-overlay"
          className="fixed inset-0 z-[220] flex items-end justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          {/* Dim backdrop — click to close */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={props.onClose}
          />

          {/* Sheet */}
          <motion.div
            key="profile-sheet-panel"
            className="relative w-full max-w-3xl mx-3 mb-3"
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
          >
            <div className="glass rounded-3xl border border-white/10 overflow-hidden max-h-[75vh] flex flex-col">
              {/* Header */}
              <div className="px-5 py-4 border-b border-white/10 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs text-gray-400 font-mono uppercase tracking-widest">User Profile</div>
                  <div className="text-lg font-extrabold mt-1 truncate">
                    {profile?.Name ?? (loading ? "Loading…" : "—")}
                  </div>
                  <div className="text-sm text-gray-400 mt-0.5 truncate">{activeRoomLabel}</div>
                </div>
                <button
                  onClick={props.onClose}
                  className="p-2 rounded-xl hover:bg-white/10 text-gray-300 transition-colors shrink-0"
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 overflow-y-auto">
                {loading ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-4">
                      <Skeleton className="h-14 w-14 rounded-full" />
                      <div className="flex-1 space-y-3">
                        <Skeleton className="h-4 w-2/3" />
                        <Skeleton className="h-4 w-1/2" />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      {[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}
                    </div>
                  </div>
                ) : error ? (
                  <div className="space-y-3">
                    <div className="text-red-300 font-semibold">Failed to load profile</div>
                    <div className="text-sm text-gray-400">{error}</div>
                    <button
                      className="px-4 py-2 rounded-xl bg-purple-500/20 border border-purple-500/30 text-purple-300 font-extrabold hover:brightness-110 transition"
                      onClick={() => { if (props.userId != null) void fetchProfile(props.userId); }}
                    >
                      Retry
                    </button>
                  </div>
                ) : profile ? (
                  <>
                    {/* Avatar + rep */}
                    <div className="flex items-center gap-4">
                      <Avatar name={profile.Name} sizePx={54} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="info">REP {profile.ReputationScore}</Badge>
                        </div>
                        <div className="text-sm text-gray-400 mt-2">
                          City: <span className="text-gray-200">{profile.City}</span>
                        </div>
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="mt-5 grid grid-cols-3 gap-3">
                      <div className="p-4 rounded-2xl border border-white/10 bg-white/5 text-center">
                        <div className="text-[11px] text-gray-400 uppercase tracking-widest font-bold">Votes Cast</div>
                        <div className="text-2xl font-extrabold mt-2 font-mono text-purple-300">{profile.total_votes_cast}</div>
                      </div>
                      <div className="p-4 rounded-2xl border border-white/10 bg-white/5 text-center">
                        <div className="text-[11px] text-gray-400 uppercase tracking-widest font-bold">Tracks Queued</div>
                        <div className="text-2xl font-extrabold mt-2 font-mono text-emerald-300">{profile.tracks_queued}</div>
                      </div>
                      <div className="p-4 rounded-2xl border border-white/10 bg-white/5 text-center">
                        <div className="text-[11px] text-gray-400 uppercase tracking-widest font-bold">Rooms Joined</div>
                        <div className="text-2xl font-extrabold mt-2 font-mono text-amber-300">{profile.joined_rooms_count}</div>
                      </div>
                    </div>

                    {/* Badges */}
                    {profile.badges && profile.badges.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {profile.badges.map((badge) => (
                          <span
                            key={badge}
                            className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
                              badge === "Trendsetter" ? "bg-purple-500/20 text-purple-300 border-purple-500/30"
                              : badge === "Voter"      ? "bg-blue-500/20 text-blue-300 border-blue-500/30"
                              : badge === "Social"     ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                              : badge === "VIP"        ? "bg-amber-500/20 text-amber-300 border-amber-500/30"
                              : badge === "Legend"     ? "bg-red-500/20 text-red-300 border-red-500/30"
                              : "bg-white/10 text-gray-300 border-white/20"
                            }`}
                          >
                            {badge === "Trendsetter" && "🎵 "}
                            {badge === "Voter"       && "🗳️ "}
                            {badge === "Social"      && "🤝 "}
                            {badge === "VIP"         && "⭐ "}
                            {badge === "Legend"      && "🏆 "}
                            {badge}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="mt-5 flex items-center gap-3 flex-wrap">
                      {profile.active_room ? (
                        <>
                          <button
                            onClick={() => {
                              props.onViewRoom(profile.active_room!.RoomID);
                              props.onClose();
                            }}
                            className="flex-1 py-2.5 rounded-2xl border border-purple-500/40 bg-purple-500/10 text-purple-300 font-extrabold hover:bg-purple-500/20 active:scale-95 transition"
                          >
                            View Room
                          </button>
                          <button
                            onClick={() => {
                              (props.onJumpToRoom ?? props.onViewRoom)(profile.active_room!.RoomID);
                              props.onClose();
                            }}
                            className="flex-1 py-2.5 rounded-2xl bg-purple-500 text-black font-extrabold hover:brightness-110 active:scale-95 transition"
                          >
                            Jump to Room
                          </button>
                        </>
                      ) : (
                        <button
                          disabled
                          className="flex-1 py-2.5 rounded-2xl bg-white/5 border border-white/10 text-gray-500 font-extrabold cursor-not-allowed"
                        >
                          No Active Room
                        </button>
                      )}
                      <button
                        onClick={props.onClose}
                        className="px-6 py-2.5 rounded-2xl border border-white/10 bg-white/5 text-gray-200 font-extrabold hover:bg-white/10 active:scale-95 transition"
                      >
                        Close
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-gray-400 text-sm">No profile loaded.</div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
