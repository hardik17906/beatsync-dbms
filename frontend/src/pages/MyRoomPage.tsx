import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LogOut, MessageSquare, Plus, Send, ThumbsDown, ThumbsUp, Users } from "lucide-react";
import type { PageKey } from "../components/Layout/Sidebar";
import type { ChatMessage, Participant, QueueHistoryItem, QueueItem, Room, Track } from "../types";
import { api } from "../api";
import { useAppContext } from "../context/AppContext";
import { useProfileSheet } from "../context/ProfileSheetContext";
import { Badge } from "../components/UI/Badge";
import { Avatar } from "../components/UI/Avatar";
import { Skeleton } from "../components/UI/Skeleton";
import { Modal } from "../components/UI/Modal";
import { NowPlayingBar } from "../components/NowPlayingBar";
import { formatDuration, timeAgo } from "../utils/formatters";
import { genreColorClass, statusColors } from "../utils/colors";

type VoteType = "Upvote" | "Downvote";

export function MyRoomPage(props: {
  tracks: Track[];
  onNavigate: (key: PageKey) => void;
}) {
  const ctx = useAppContext();
  const { openProfile } = useProfileSheet();
  const roomId = ctx.activeRoomId;
  const userId = ctx.selectedUserId;

  const [roomDetails, setRoomDetails] = useState<Room | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [history, setHistory] = useState<QueueHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [queueLoading, setQueueLoading] = useState(false);
  const [participantsLoading, setParticipantsLoading] = useState(false);

  const [showHistory, setShowHistory] = useState(false);
  const [showChat, setShowChat] = useState(false);

  // Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const lastChatIdRef = useRef(0);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const chatPollRef = useRef<number | null>(null);

  const [tracksQuery, setTracksQuery] = useState("");

  const [userVotes, setUserVotes] = useState<Record<number, VoteType | null>>({});
  const [isVoting, setIsVoting] = useState<number | null>(null);

  const pollRef = useRef<number | null>(null);
  const lastQueueIdsRef = useRef<Set<number>>(new Set());

  const orderedQueue = useMemo(() => {
    const list = [...queue];
    list.sort((a, b) => (a.QueuePosition - b.QueuePosition) || (a.QueueID - b.QueueID));
    return list;
  }, [queue]);

  const queueTrackIds = useMemo(() => new Set(queue.map((q) => q.TrackID).filter((x): x is number => typeof x === "number")), [queue]);

  const filteredTracks = useMemo(() => {
    const q = tracksQuery.trim().toLowerCase();
    if (!q) return props.tracks;
    return props.tracks.filter((t) => {
      const titleOk = t.Title.toLowerCase().includes(q);
      const artistOk = t.ArtistName.toLowerCase().includes(q);
      return titleOk || artistOk;
    });
  }, [props.tracks, tracksQuery]);

  const fetchRoomDetails = async (id: number) => {
    const r = await api.rooms.get(id);
    setRoomDetails(r);
  };

  const fetchQueue = async (id: number) => {
    const q = await api.rooms.queue(id);
    setQueue(q as QueueItem[]);
  };

  const fetchParticipants = async (id: number) => {
    const p = await api.rooms.participants(id);
    setParticipants(p as Participant[]);
  };

  const fetchUserVotes = async (id: number, uid: number) => {
    const votesMap = await api.rooms.userVotes(id, uid);
    const next: Record<number, VoteType | null> = {};
    for (const item of queue) next[item.QueueID] = null;
    for (const [qid, vt] of Object.entries(votesMap || {})) {
      const qidNum = Number(qid);
      next[qidNum] = vt as VoteType;
    }
    setUserVotes(next);
  };

  // Initial load and polling while in room
  useEffect(() => {
    if (!roomId || !userId) return;
    let cancelled = false;

    const load = async () => {
      setQueueLoading(true);
      setParticipantsLoading(true);
      try {
        await fetchRoomDetails(roomId);
        const [q, p, votes] = await Promise.all([
          api.rooms.queue(roomId),
          api.rooms.participants(roomId),
          api.rooms.userVotes(roomId, userId),
        ]);
        if (cancelled) return;
        setQueue(q as QueueItem[]);
        setParticipants(p as Participant[]);

        const nextVotes: Record<number, VoteType | null> = {};
        for (const qi of (q as QueueItem[])) nextVotes[qi.QueueID] = null;
        for (const [qid, vt] of Object.entries(votes || {})) {
          const qidNum = Number(qid);
          nextVotes[qidNum] = vt as VoteType;
        }
        setUserVotes(nextVotes);

        lastQueueIdsRef.current = new Set((q as QueueItem[]).map((x) => x.QueueID));
      } finally {
        if (!cancelled) {
          setQueueLoading(false);
          setParticipantsLoading(false);
        }
      }
    };

    void load();

    // Poll queue + participants every 5 seconds
    pollRef.current = window.setInterval(() => {
      void (async () => {
        try {
          const [q, p, votes] = await Promise.all([
            api.rooms.queue(roomId),
            api.rooms.participants(roomId),
            api.rooms.userVotes(roomId, userId),
          ]);
          if (cancelled) return;

          // Song-request notification: detect newly added queue items
          const prevIds = lastQueueIdsRef.current;
          const newItems = (q as QueueItem[]).filter((item) => !prevIds.has(item.QueueID));
          newItems.forEach((item) => {
            ctx.pushToast(
              `🎵 New Request: "${item.Title}" added by ${item.AddedBy}!`,
              "info"
            );
          });

          setQueue(q as QueueItem[]);
          setParticipants(p as Participant[]);

          const nextVotes: Record<number, VoteType | null> = {};
          for (const qi of (q as QueueItem[])) nextVotes[qi.QueueID] = null;
          for (const [qid, vt] of Object.entries(votes || {})) {
            const qidNum = Number(qid);
            nextVotes[qidNum] = vt as VoteType;
          }
          setUserVotes(nextVotes);

          lastQueueIdsRef.current = new Set((q as QueueItem[]).map((x) => x.QueueID));
        } catch {
          // Silent polling failures (toasts are reserved for user actions)
        }
      })();
    }, 5000);

    return () => {
      cancelled = true;
      if (pollRef.current != null) window.clearInterval(pollRef.current);
    };
  }, [roomId, userId]);

  // Fetch history when toggled on
  useEffect(() => {
    if (!roomId || !showHistory) return;
    let cancelled = false;
    setHistoryLoading(true);
    void (async () => {
      try {
        const h = await api.rooms.history(roomId);
        if (cancelled) return;
        setHistory(h as QueueHistoryItem[]);
      } catch (e) {
        const msg = (e as Error).message || "Failed to load history";
        if (!cancelled) ctx.pushToast(msg, "error");
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [roomId, showHistory]); // eslint-disable-line react-hooks/exhaustive-deps

  // Chat: load + poll when chat panel is open
  useEffect(() => {
    if (!roomId || !showChat) {
      if (chatPollRef.current != null) window.clearInterval(chatPollRef.current);
      return;
    }
    let cancelled = false;

    const loadChat = async (sinceId?: number) => {
      try {
        const msgs = await api.rooms.chat(roomId, sinceId);
        if (cancelled) return;
        if (msgs.length > 0) {
          setChatMessages((prev) => {
            const existingIds = new Set(prev.map((m) => m.ChatID));
            const newMsgs = (msgs as ChatMessage[]).filter((m) => !existingIds.has(m.ChatID));
            return [...prev, ...newMsgs];
          });
          lastChatIdRef.current = Math.max(...(msgs as ChatMessage[]).map((m) => m.ChatID));
        }
      } catch { /* silent */ }
    };

    // Initial load
    lastChatIdRef.current = 0;
    setChatMessages([]);
    void loadChat();

    chatPollRef.current = window.setInterval(() => {
      void loadChat(lastChatIdRef.current);
    }, 3000);

    return () => {
      cancelled = true;
      if (chatPollRef.current != null) window.clearInterval(chatPollRef.current);
    };
  }, [roomId, showChat]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll chat to bottom
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  const sendChat = async () => {
    if (!roomId || !userId || !chatInput.trim()) return;
    setChatSending(true);
    try {
      await api.rooms.sendChat(roomId, { user_id: userId, message: chatInput.trim() });
      setChatInput("");
      // Immediately fetch new messages
      const msgs = await api.rooms.chat(roomId, lastChatIdRef.current);
      if (msgs.length > 0) {
        setChatMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.ChatID));
          const newMsgs = (msgs as ChatMessage[]).filter((m) => !existingIds.has(m.ChatID));
          return [...prev, ...newMsgs];
        });
        lastChatIdRef.current = Math.max(...(msgs as ChatMessage[]).map((m) => m.ChatID));
      }
    } catch (e) {
      ctx.pushToast((e as Error).message || "Send failed", "error");
    } finally {
      setChatSending(false);
    }
  };

  const onLeave = async () => {
    if (!roomId || !userId) return;
    try {
      await api.rooms.leave({ user_id: userId, room_id: roomId });
      ctx.setActiveRoomId(null);
      ctx.pushToast("Left room", "success");
      props.onNavigate("rooms");
    } catch (e) {
      ctx.pushToast((e as Error).message || "Failed to leave room", "error");
    }
  };

  const onVote = async (queueId: number, voteType: VoteType) => {
    if (!roomId || !userId) return;
    setIsVoting(queueId);
    const prevQueueIds = new Set<number>(queue.map((q) => q.QueueID));
    try {
      await api.votes.cast({ user_id: userId, queue_id: queueId, vote_type: voteType });

      const [nextQueue, votes] = await Promise.all([
        api.rooms.queue(roomId),
        api.rooms.userVotes(roomId, userId),
      ]);
      setQueue(nextQueue as QueueItem[]);

      const nextVotes: Record<number, VoteType | null> = {};
      for (const qi of (nextQueue as QueueItem[])) nextVotes[qi.QueueID] = null;
      for (const [qid, vt] of Object.entries(votes || {})) {
        const qidNum = Number(qid);
        nextVotes[qidNum] = vt as VoteType;
      }
      setUserVotes(nextVotes);

      const nextQueueIds = new Set<number>((nextQueue as QueueItem[]).map((x) => x.QueueID));
      const removed = [...prevQueueIds].filter((id) => !nextQueueIds.has(id));
      if (removed.length > 0) {
        ctx.pushToast("Track removed: too many downvotes", "info");
      }
    } catch (e) {
      ctx.pushToast((e as Error).message || "Vote failed", "error");
    } finally {
      setIsVoting(null);
    }
  };

  if (!roomId || !userId) {
    return (
      <div className="max-w-4xl mx-auto pt-24 pb-24 px-4 sm:px-6">
        <div className="glass rounded-2xl p-10 border border-white/10 text-center">
          <div className="text-5xl">🎧</div>
          <div className="mt-4 text-2xl font-extrabold">You're not in any room</div>
          <div className="text-sm text-gray-400 mt-2">Browse and join an active session to start voting.</div>
          <button
            onClick={() => props.onNavigate("rooms")}
            className="mt-6 px-5 py-3 rounded-2xl bg-purple-500 text-black font-extrabold hover:brightness-110 transition"
          >
            Browse Rooms
          </button>
        </div>
      </div>
    );
  }

  const status = roomDetails ? statusColors[roomDetails.Status] : null;
  const roomName = roomDetails?.RoomName ?? "Loading room…";

  return (
    <div className="max-w-7xl mx-auto pt-20 pb-24 px-4 sm:px-6">
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-purple-500/20 rounded-xl flex items-center justify-center">
              <span className="text-purple-300 font-extrabold">♪</span>
            </div>
            <div>
              <h2 className="text-3xl font-extrabold">{roomName}</h2>
              <div className="mt-1 flex items-center gap-2 text-sm text-gray-400">
                <span>{roomDetails?.ZoneName ?? "—"}</span>
                <span>•</span>
                <span>Host: {roomDetails?.HostName ?? "—"}</span>
              </div>
            </div>
          </div>
          {roomDetails && status && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Badge variant="neutral" className={`border-white/10 ${status.bg} ${status.text} ${status.border}`}>
                <span className="font-semibold">{roomDetails.Status}</span>
              </Badge>
              <div className="text-sm text-gray-400">
                {roomDetails.ActiveParticipants} / {roomDetails.Capacity} 👥
              </div>
              <div className="text-sm text-emerald-300">Active Session</div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onLeave}
            className="px-4 py-2 rounded-xl border border-red-500/30 text-red-300 hover:bg-red-500/10 font-bold flex items-center gap-2"
          >
            <LogOut size={18} />
            Leave Room
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Queue / History */}
        <div className="lg:col-span-2 space-y-6">
          <div className="glass rounded-2xl p-6 border border-white/10">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold">Queue</span>
                <span className="text-xs text-gray-500 font-mono">{orderedQueue.length} tracks</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => { setShowChat((v) => !v); setShowHistory(false); }}
                  className={`px-3 py-1.5 rounded-xl border text-sm font-bold transition flex items-center gap-1.5 ${
                    showChat ? "border-purple-500/40 bg-purple-500/10 text-purple-300" : "border-white/10 bg-white/5 text-gray-300 hover:bg-white/10"
                  }`}
                >
                  <MessageSquare size={14} />
                  Chat
                </button>
                <button
                  onClick={() => { setShowHistory((v) => !v); setShowChat(false); }}
                  className={`px-3 py-1.5 rounded-xl border text-sm font-bold transition ${
                    showHistory ? "border-purple-500/40 bg-purple-500/10 text-purple-300" : "border-white/10 bg-white/5 text-gray-300 hover:bg-white/10"
                  }`}
                >
                  {showHistory ? "Back to Queue" : "History"}
                </button>
              </div>
            </div>

            {/* Now Playing Bar */}
            {!showHistory && !showChat && orderedQueue.length > 0 && roomId && userId && (
              <NowPlayingBar
                track={orderedQueue[0]}
                roomId={roomId}
                userId={userId}
                onSkipped={() => {
                  if (roomId) void (async () => {
                    const q = await api.rooms.queue(roomId);
                    setQueue(q as QueueItem[]);
                  })();
                }}
              />
            )}

            {showChat ? (
              <div className="flex flex-col" style={{ height: "55vh" }}>
                {/* Messages */}
                <div className="flex-1 overflow-y-auto pr-1 space-y-3 mb-3">
                  {chatMessages.length === 0 && (
                    <div className="py-10 text-center text-gray-400 text-sm">No messages yet. Say hi! 👋</div>
                  )}
                  {chatMessages.map((msg) => {
                    const isOwn = msg.UserID === userId;
                    return (
                      <div key={msg.ChatID} className={`flex items-end gap-2 ${isOwn ? "flex-row-reverse" : ""}`}>
                        {!isOwn && (
                          <button onClick={() => openProfile(msg.UserID)}>
                            <Avatar name={msg.Name} sizePx={28} onClick={() => openProfile(msg.UserID)} />
                          </button>
                        )}
                        <div className={`max-w-[75%] ${isOwn ? "items-end" : "items-start"} flex flex-col gap-0.5`}>
                          {!isOwn && (
                            <button
                              onClick={() => openProfile(msg.UserID)}
                              className="text-[11px] text-gray-400 font-semibold hover:text-purple-300 transition-colors text-left"
                            >
                              {msg.Name}
                            </button>
                          )}
                          <div
                            className={`px-3 py-2 rounded-2xl text-sm ${
                              isOwn
                                ? "bg-purple-500/30 border border-purple-500/30 text-purple-100 rounded-br-sm"
                                : "bg-white/10 border border-white/10 text-gray-100 rounded-bl-sm"
                            }`}
                          >
                            {msg.Message}
                          </div>
                          <div className="text-[10px] text-gray-500">{timeAgo(msg.SentAt)}</div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatBottomRef} />
                </div>

                {/* Input */}
                <div className="flex items-center gap-2 border-t border-white/10 pt-3">
                  <input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value.slice(0, 500))}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void sendChat(); } }}
                    placeholder="Type a message…"
                    className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm"
                  />
                  <button
                    onClick={() => void sendChat()}
                    disabled={chatSending || !chatInput.trim()}
                    className="p-2.5 rounded-xl bg-purple-500 text-black hover:brightness-110 transition disabled:opacity-50"
                  >
                    <Send size={16} />
                  </button>
                </div>
              </div>
            ) : showHistory ? (
              <div>
                {historyLoading && (
                  <div className="space-y-3">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <Skeleton key={idx} className="h-16" />
                    ))}
                  </div>
                )}
                {!historyLoading && history.length === 0 && (
                  <div className="py-10 text-center text-gray-400">
                    No removed tracks yet.
                  </div>
                )}
                {!historyLoading && history.length > 0 && (
                  <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
                    {history.map((h) => {
                      const reason = h.Reason || "";
                      const isAuto = reason.toLowerCase().includes("auto removed");
                      const isPlayed = reason.toLowerCase().includes("played");
                      const isSkipped = reason.toLowerCase().includes("skipped");
                      const variant = isAuto ? "error" : isSkipped ? "warning" : isPlayed ? "success" : "info";
                      return (
                        <div
                          key={h.HistoryID}
                          className="p-4 rounded-xl border border-white/10 bg-white/5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="font-bold truncate">{h.Title}</div>
                            <div className="text-xs text-gray-400 truncate mt-1">{h.ArtistName}</div>
                          </div>
                          <div className="flex items-center gap-3 flex-wrap">
                            <Badge variant={variant as any}>{reason || "—"}</Badge>
                            <div className="text-sm text-gray-300 font-mono">
                              👍 {h.FinalUpvotes} / 👎 {h.FinalDownvotes}
                            </div>
                            <div
                              className="text-xs text-gray-400"
                              title={`Removed at: ${new Date(h.RemovalTime).toLocaleString()}`}
                            >
                              {timeAgo(h.RemovalTime)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div>
                {queueLoading && orderedQueue.length === 0 ? (
                  <div className="space-y-3">
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <Skeleton key={idx} className="h-20" />
                    ))}
                  </div>
                ) : orderedQueue.length === 0 ? (
                  <div className="py-12 text-center border-2 border-dashed border-white/10 rounded-xl">
                    <div className="text-4xl">🎵</div>
                    <div className="mt-3 font-bold">No tracks in queue yet.</div>
                    <div className="text-sm text-gray-400 mt-1">Add one below!</div>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
                    <AnimatePresence initial={false}>
                      {orderedQueue.map((item, idx) => {
                        const currentVote = userVotes[item.QueueID] ?? null;
                        const atRisk = item.Downvotes > 2;
                        const upActive = currentVote === "Upvote";
                        const downActive = currentVote === "Downvote";
                        return (
                          <motion.div
                            key={item.QueueID}
                            initial={{ opacity: 0, x: 22 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 18 }}
                            transition={{ type: "spring", stiffness: 260, damping: 20 }}
                            className={`p-4 rounded-xl border transition-colors ${
                              atRisk
                                ? "border-red-500/30 bg-red-500/10"
                                : "border-white/10 bg-white/5 hover:border-white/20"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-lg bg-black/30 border border-white/10 flex items-center justify-center text-gray-300 font-extrabold">
                                  {idx + 1}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold truncate">{item.Title}</div>
                                  <div className="text-xs text-gray-400 truncate mt-1">{item.ArtistName}</div>
                                  <div className="text-[11px] text-gray-500 mt-2">
                                    Added by{" "}
                                    <button
                                      onClick={() => {
                                        if (item.AddedByUserID != null) openProfile(item.AddedByUserID);
                                      }}
                                      disabled={item.AddedByUserID == null}
                                      className={`text-gray-200 font-semibold ${
                                        item.AddedByUserID == null
                                          ? "opacity-60 cursor-not-allowed"
                                          : "underline decoration-transparent hover:decoration-purple-300/60 hover:text-purple-300 transition-colors"
                                      }`}
                                    >
                                      {item.AddedBy}
                                    </button>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-4">
                                <div className="flex items-center gap-2">
                                  <motion.button
                                    whileTap={{ scale: 0.92 }}
                                    onClick={() => void onVote(item.QueueID, "Upvote")}
                                    disabled={isVoting === item.QueueID}
                                    className={`p-2 rounded-lg transition-colors ${
                                      upActive ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30" : "hover:bg-emerald-500/10 text-gray-300 border border-transparent"
                                    }`}
                                  >
                                    <ThumbsUp size={18} />
                                  </motion.button>
                                  <div className="text-sm font-mono text-gray-300 w-6 text-center">{item.Upvotes}</div>
                                </div>

                                <div className="flex items-center gap-2">
                                  <motion.button
                                    whileTap={{ scale: 0.92 }}
                                    onClick={() => void onVote(item.QueueID, "Downvote")}
                                    disabled={isVoting === item.QueueID}
                                    className={`p-2 rounded-lg transition-colors ${
                                      downActive ? "bg-red-500/15 text-red-300 border border-red-500/30" : "hover:bg-red-500/10 text-gray-300 border border-transparent"
                                    }`}
                                  >
                                    <ThumbsDown size={18} />
                                  </motion.button>
                                  <div className="text-sm font-mono text-gray-300 w-6 text-center">{item.Downvotes}</div>
                                </div>
                              </div>
                            </div>

                            {atRisk && (
                              <div className="mt-3 text-xs text-red-200 font-semibold flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-red-400" />
                                At risk of removal
                              </div>
                            )}
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Add track + Participants */}
        <div className="lg:col-span-1 space-y-6">
          <div className="glass rounded-2xl p-6 border border-white/10">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Plus size={18} className="text-purple-300" />
                <div className="text-sm font-extrabold">Add Track</div>
              </div>
            </div>

            <input
              value={tracksQuery}
              onChange={(e) => setTracksQuery(e.target.value)}
              placeholder="Search tracks by title or artist…"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm"
            />

            <div className="mt-4 max-h-[44vh] overflow-y-auto pr-1 space-y-2">
              {filteredTracks.length === 0 ? (
                <div className="py-10 text-center border-2 border-dashed border-white/10 rounded-xl">
                  <div className="text-4xl">🎚️</div>
                  <div className="mt-3 font-bold">No tracks found</div>
                  <div className="text-sm text-gray-400 mt-1">Try a different search.</div>
                </div>
              ) : (
                filteredTracks.map((t) => {
                  const inQueue = queueTrackIds.has(t.TrackID);
                  return (
                    <div key={t.TrackID} className="p-3 rounded-xl border border-white/10 bg-white/5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-bold truncate">{t.Title}</div>
                        <div className="text-xs text-gray-400 truncate mt-1">{t.ArtistName}</div>
                        <div className="flex items-center gap-2 mt-3 flex-wrap">
                          <span className={`inline-flex px-2 py-1 rounded-full text-[11px] border ${genreColorClass(t.Genre)}`}>
                            {t.Genre ?? "Genre"}
                          </span>
                          <span className="text-xs text-gray-500 font-mono">{formatDuration(t.Duration)}</span>
                        </div>
                      </div>

                      <button
                        disabled={inQueue || !roomId || !userId}
                        onClick={async () => {
                          if (!roomId || !userId) return;
                          try {
                            await api.queue.add({ room_id: roomId, track_id: t.TrackID, user_id: userId });
                            ctx.pushToast("Track added!", "success");
                            const q = await api.rooms.queue(roomId);
                            setQueue(q as QueueItem[]);
                          } catch (e) {
                            const msg = (e as Error).message || "Add track failed";
                            if (/duplicate|unique/i.test(msg)) ctx.pushToast("Track already in queue", "error");
                            else ctx.pushToast(msg, "error");
                          }
                        }}
                        className={`px-3 py-2 rounded-xl font-extrabold border transition-all ${
                          inQueue
                            ? "bg-gray-800 text-gray-500 cursor-not-allowed border-white/5"
                            : "bg-white text-black border-white/20 hover:bg-purple-500/20 border-purple-500/20"
                        }`}
                      >
                        {inQueue ? "In Queue" : "+ Add"}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="glass rounded-2xl p-6 border border-white/10">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Users size={18} className="text-emerald-300" />
                <div className="text-sm font-extrabold">Participants</div>
              </div>
              <div className="text-xs text-gray-500 font-mono">{participants.length} listeners</div>
            </div>

            {participantsLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-14" />
                ))}
              </div>
            ) : participants.length === 0 ? (
              <div className="py-10 text-center text-gray-400">No active listeners yet.</div>
            ) : (
              <div className="space-y-3">
                {participants.map((p) => {
                  const isYou = p.UserID === userId;
                  return (
                    <div key={p.UserID} className="flex items-center gap-3">
                      <Avatar name={p.Name} sizePx={40} onClick={() => openProfile(p.UserID)} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => openProfile(p.UserID)}
                            className="font-bold truncate underline decoration-transparent hover:decoration-purple-300/60 hover:text-purple-300 transition-colors text-left"
                          >
                            {p.Name}
                          </button>
                          {isYou && <span className="text-[11px] font-extrabold px-2 py-1 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/25">You</span>}
                        </div>
                        <div className="text-[11px] text-gray-500 mt-1">Active Listener</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

