import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Database,
  LogOut,
  Music,
  Plus,
  ShieldAlert,
  Terminal,
  ThumbsDown,
  ThumbsUp,
  Users,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  LogEntry,
  Participant,
  QueueHistoryItem,
  QueueItem,
  Room,
  Track,
  User,
  Zone,
} from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:5000").replace(/\/$/, "");

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    const text = await res.text();
    throw new Error(
      `Expected JSON from ${API_BASE}${url}, got non-JSON response. ` +
        `Check backend URL/port. Preview: ${text.slice(0, 80)}`,
    );
  }
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.message || "Request failed");
  }
  return data as T;
}

export default function App() {
  const [users, setUsers] = useState<User[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [roomHistory, setRoomHistory] = useState<QueueHistoryItem[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<number | null>(null);
  const [joinedRoomId, setJoinedRoomId] = useState<number | null>(null);
  /** Rooms where the current user is Host (Enter Room even if participant row points elsewhere). */
  const [hostRoomIds, setHostRoomIds] = useState<number[]>([]);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [newUserName, setNewUserName] = useState("");
  const [zones, setZones] = useState<Zone[]>([]);
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomCapacity, setNewRoomCapacity] = useState("10");
  const [newRoomZoneId, setNewRoomZoneId] = useState<number | null>(null);
  const [newRoomVisibility, setNewRoomVisibility] = useState<"ZoneOnly" | "Global">("ZoneOnly");
  // Transaction demos
  const [txn1RoomId, setTxn1RoomId] = useState<number | null>(null);
  const [txn1Queues, setTxn1Queues] = useState<QueueItem[]>([]);
  const [txn1QueueId, setTxn1QueueId] = useState<number | null>(null);

  const [txn2RoomId, setTxn2RoomId] = useState<number | null>(null);
  const [txn2Queues, setTxn2Queues] = useState<QueueItem[]>([]);
  const [txn2QueueId, setTxn2QueueId] = useState<number | null>(null);

  const [txn3RoomId, setTxn3RoomId] = useState<number | null>(null);
  const [txn3UserA, setTxn3UserA] = useState<number | null>(null);
  const [txn3UserB, setTxn3UserB] = useState<number | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [showDebug, setShowDebug] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<{ id: string; message: string; type: "trigger" | "success" | "error" }[]>([]);
  const logEndRef = useRef<HTMLDivElement>(null);

  const currentUser = useMemo(
    () => users.find((u) => u.UserID === currentUserId) ?? users[0],
    [users, currentUserId],
  );
  const activeRoom = rooms.find((r) => r.RoomID === activeRoomId);

  const isInRoom = (room: Room) =>
    joinedRoomId === room.RoomID || hostRoomIds.includes(room.RoomID);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const [usersRes, roomsRes, tracksRes, zonesRes] = await Promise.all([
          requestJson<{ users: User[] }>("/api/users"),
          requestJson<{ rooms: Room[] }>("/api/rooms"),
          requestJson<{ tracks: Track[] }>("/api/tracks"),
          requestJson<{ zones: Zone[] }>("/api/zones"),
        ]);
        setUsers(usersRes.users);
        const firstUserId = usersRes.users[0]?.UserID ?? null;
        setCurrentUserId(firstUserId);
        setRooms(roomsRes.rooms);
        setTracks(tracksRes.tracks);
        setZones(zonesRes.zones);
        setNewRoomZoneId((z) => z ?? zonesRes.zones[0]?.ZoneID ?? null);
        setTxn3UserA(usersRes.users[0]?.UserID ?? null);
        setTxn3UserB(usersRes.users[1]?.UserID ?? usersRes.users[0]?.UserID ?? null);

        const firstRoomId = roomsRes.rooms[0]?.RoomID ?? null;
        setTxn1RoomId(firstRoomId);
        setTxn2RoomId(firstRoomId);
        setTxn3RoomId(firstRoomId);
        if (firstUserId) {
          await refreshCurrentUserMembership(firstUserId);
        }
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  useEffect(() => {
    if (!currentUserId) return;
    void refreshCurrentUserMembership(currentUserId);
  }, [currentUserId]);

  useEffect(() => {
    if (!activeRoomId) {
      setQueue([]);
      setRoomHistory([]);
      setParticipants([]);
      return;
    }
    void refreshRoomData(activeRoomId);
  }, [activeRoomId]);

  const addToast = (message: string, type: "trigger" | "success" | "error" = "success") => {
    const id = Math.random().toString(36).slice(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3000);
  };

  const addLog = (type: LogEntry["type"], message: string) => {
    const entry: LogEntry = {
      id: Math.random().toString(36).slice(2, 9),
      timestamp: new Date().toLocaleTimeString(),
      type,
      message,
    };
    setLogs((prev) => [...prev, entry]);
  };

  const refreshRooms = async () => {
    const roomsRes = await requestJson<{ rooms: Room[] }>("/api/rooms");
    setRooms(roomsRes.rooms);
  };

  const refreshUsers = async () => {
    const usersRes = await requestJson<{ users: User[] }>("/api/users");
    setUsers(usersRes.users);
    if (!txn3UserA && usersRes.users[0]) setTxn3UserA(usersRes.users[0].UserID);
    if (!txn3UserB && usersRes.users[1]) setTxn3UserB(usersRes.users[1].UserID);
  };

  const refreshRoomData = async (roomId: number) => {
    const [queueRes, participantsRes, historyRes] = await Promise.all([
      requestJson<{ queue: QueueItem[] }>(`/api/rooms/${roomId}/queue`),
      requestJson<{ participants: Participant[] }>(`/api/rooms/${roomId}/participants`),
      requestJson<{ history: QueueHistoryItem[] }>(`/api/rooms/${roomId}/history`),
    ]);
    setQueue(queueRes.queue);
    setParticipants(participantsRes.participants);
    setRoomHistory(historyRes.history);
  };

  const loadRoomQueue = async (roomId: number, setItems: (v: QueueItem[]) => void, setSelected: (v: number | null) => void) => {
    const res = await requestJson<{ queue: QueueItem[] }>(`/api/rooms/${roomId}/queue`);
    setItems(res.queue);
    setSelected(res.queue[0]?.QueueID ?? null);
  };

  useEffect(() => {
    if (txn1RoomId == null) return;
    void loadRoomQueue(txn1RoomId, setTxn1Queues, setTxn1QueueId);
  }, [txn1RoomId]);

  useEffect(() => {
    if (txn2RoomId == null) return;
    void loadRoomQueue(txn2RoomId, setTxn2Queues, setTxn2QueueId);
  }, [txn2RoomId]);

  const refreshCurrentUserMembership = async (userId: number) => {
    const membershipRes = await requestJson<{
      room_id: number | null;
      host_room_ids?: number[];
    }>(`/api/users/${userId}/active-room`);
    setJoinedRoomId(membershipRes.room_id);
    const hosts = membershipRes.host_room_ids ?? [];
    setHostRoomIds(hosts);
    if (activeRoomId != null) {
      const keep =
        membershipRes.room_id === activeRoomId || hosts.includes(activeRoomId);
      if (!keep) setActiveRoomId(null);
    }
  };

  const joinRoom = async (roomId: number) => {
    if (!currentUser) return;
    try {
      await requestJson("/api/rooms/join", {
        method: "POST",
        body: JSON.stringify({ user_id: currentUser.UserID, room_id: roomId }),
      });
      addLog("SYSTEM", `Joined room ${roomId}`);
      addToast("Joined room successfully", "success");
      await refreshCurrentUserMembership(currentUser.UserID);
      setActiveRoomId(roomId);
      await refreshRooms();
      await refreshRoomData(roomId);
    } catch (err) {
      const message = (err as Error).message;
      addLog("ERROR", message);
      addToast(message, "error");
    }
  };

  const leaveRoom = async () => {
    if (!currentUser || !activeRoomId) return;
    try {
      await requestJson("/api/rooms/leave", {
        method: "POST",
        body: JSON.stringify({ user_id: currentUser.UserID, room_id: activeRoomId }),
      });
      addLog("SYSTEM", `Left room ${activeRoomId}`);
      addToast("Left room", "success");
      setActiveRoomId(null);
      await refreshCurrentUserMembership(currentUser.UserID);
      await refreshRooms();
    } catch (err) {
      const message = (err as Error).message;
      addLog("ERROR", message);
      addToast(message, "error");
    }
  };

  const addTrackToQueue = async (trackId: number) => {
    if (!currentUser || !activeRoomId) return;
    try {
      await requestJson("/api/queue", {
        method: "POST",
        body: JSON.stringify({
          room_id: activeRoomId,
          track_id: trackId,
          user_id: currentUser.UserID,
        }),
      });
      addLog("SYSTEM", "Track added to queue");
      addToast("Track added", "success");
      await refreshRoomData(activeRoomId);
    } catch (err) {
      const message = (err as Error).message;
      addLog("ERROR", message);
      addToast(message, "error");
    }
  };

  const voteTrack = async (queueId: number, voteType: "Upvote" | "Downvote") => {
    if (!currentUser || !activeRoomId) return;
    try {
      await requestJson("/api/votes", {
        method: "POST",
        body: JSON.stringify({
          user_id: currentUser.UserID,
          queue_id: queueId,
          vote_type: voteType,
        }),
      });
      addLog("SYSTEM", `${voteType} recorded`);
      await refreshRoomData(activeRoomId);
      await refreshRooms();
    } catch (err) {
      const message = (err as Error).message;
      addLog("ERROR", message);
      addToast(message, "error");
    }
  };

  const runNormalVoteTransaction = async () => {
    if (!currentUser) return;
    if (!txn1QueueId) {
      addToast("Select a queue item for Transaction 1", "error");
      return;
    }
    try {
      const res = await requestJson<{ steps: string[]; success: boolean; message?: string; upvotes?: number }>(
        "/api/simulations/normal-vote",
        {
          method: "POST",
          body: JSON.stringify({ user_id: currentUser.UserID, queue_id: txn1QueueId }),
        },
      );
      res.steps.forEach((step) => addLog("TRANSACTION", step));
      if (res.success) {
        addLog("TRANSACTION", res.message || "Transaction: Vote committed successfully");
        addToast(`Upvotes increased (${res.upvotes ?? "n/a"})`, "success");
      } else {
        addLog("ERROR", res.message || "Normal transaction failed");
        addToast(res.message || "Normal transaction failed", "error");
      }
      await refreshRooms();
      if (activeRoomId) await refreshRoomData(activeRoomId);
      else {
        if (txn1RoomId != null) await loadRoomQueue(txn1RoomId, setTxn1Queues, setTxn1QueueId);
      }
    } catch (err) {
      const message = (err as Error).message;
      addLog("ERROR", message);
      addToast(message, "error");
    }
  };

  const createRoom = async () => {
    if (!currentUser) return;
    const name = newRoomName.trim();
    const cap = Number.parseInt(newRoomCapacity, 10);
    if (!name) {
      addToast("Enter a room name", "error");
      return;
    }
    if (!newRoomZoneId) {
      addToast("No zone available — check database", "error");
      return;
    }
    if (!Number.isFinite(cap) || cap < 1) {
      addToast("Capacity must be a positive number", "error");
      return;
    }
    try {
      const res = await requestJson<{ room_id: number }>("/api/rooms", {
        method: "POST",
        body: JSON.stringify({
          room_name: name,
          host_id: currentUser.UserID,
          zone_id: newRoomZoneId,
          capacity: cap,
          visibility: newRoomVisibility,
        }),
      });
      setNewRoomName("");
      addLog("SYSTEM", `Room created: ${name} (ID ${res.room_id})`);
      addToast("Room created", "success");
      await refreshRooms();
      if (currentUserId) await refreshCurrentUserMembership(currentUserId);
    } catch (err) {
      const message = (err as Error).message;
      addLog("ERROR", message);
      addToast(message, "error");
    }
  };

  const createDemoUser = async () => {
    const name = newUserName.trim();
    if (!name) {
      addToast("Enter a name first", "error");
      return;
    }
    try {
      const res = await requestJson<{ user_id: number; message: string }>("/api/users", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      setNewUserName("");
      addLog("SYSTEM", `Created demo user ${name} (ID ${res.user_id})`);
      addToast("User created", "success");
      await refreshUsers();
    } catch (err) {
      const message = (err as Error).message;
      addLog("ERROR", message);
      addToast(message, "error");
    }
  };

  const runConcurrentVotesSimulation = async () => {
    if (!txn2QueueId) {
      addToast("Select a queue item for Transaction 2", "error");
      return;
    }
    try {
      const res = await requestJson<{ steps: string[]; success: boolean; message?: string; final_upvotes?: number; expected_upvotes?: number }>(
        "/api/simulations/concurrent-votes",
        {
          method: "POST",
          body: JSON.stringify({ queue_id: txn2QueueId }),
        },
      );
      res.steps.forEach((step) => addLog("TRANSACTION", step));
      if (res.success) {
        addToast(`Expected: ${res.expected_upvotes}, Actual: ${res.final_upvotes} (lost update)`, "success");
      } else {
        addLog("ERROR", res.message || "Concurrent votes simulation failed");
        addToast(res.message || "Concurrent votes simulation failed", "error");
      }
      if (activeRoomId) await refreshRoomData(activeRoomId);
      else {
        if (txn2RoomId != null) await loadRoomQueue(txn2RoomId, setTxn2Queues, setTxn2QueueId);
      }
    } catch (err) {
      const message = (err as Error).message;
      addLog("ERROR", message);
      addToast(message, "error");
    }
  };

  const runConcurrentVotesLockedSimulation = async () => {
    if (!txn2QueueId) {
      addToast("Select a queue item for Transaction 2", "error");
      return;
    }
    try {
      const res = await requestJson<{ steps: string[]; success: boolean; message?: string; final_upvotes?: number; expected_upvotes?: number }>(
        "/api/simulations/concurrent-votes-locked",
        {
          method: "POST",
          body: JSON.stringify({ queue_id: txn2QueueId }),
        },
      );
      res.steps.forEach((step) => addLog("TRANSACTION", step));
      if (res.success) {
        addToast(`[Locked] Expected: ${res.expected_upvotes}, Actual: ${res.final_upvotes}`, "success");
      } else {
        addLog("ERROR", res.message || "Locked concurrent votes simulation failed");
        addToast(res.message || "Locked concurrent votes simulation failed", "error");
      }
      if (activeRoomId) await refreshRoomData(activeRoomId);
      else if (txn2RoomId != null) {
        await loadRoomQueue(txn2RoomId, setTxn2Queues, setTxn2QueueId);
      }
    } catch (err) {
      const message = (err as Error).message;
      addLog("ERROR", message);
      addToast(message, "error");
    }
  };

  const runConcurrentRoomJoinSimulation = async () => {
    if (!txn3RoomId) {
      addToast("Select a room for Transaction 3", "error");
      return;
    }
    if (!txn3UserA || !txn3UserB) {
      addToast("Select two users for room join conflict", "error");
      return;
    }
    try {
      const res = await requestJson<{ steps: string[]; success: boolean; message?: string }>("/api/simulations/concurrent-room-join", {
        method: "POST",
        body: JSON.stringify({
          room_id: txn3RoomId,
          user_a: txn3UserA,
          user_b: txn3UserB,
        }),
      });
      res.steps.forEach((step) => addLog("TRANSACTION", step));
      if (res.success) {
        addToast(`Room ${txn3RoomId}: one user joined, second failed (full/trigger)`, "success");
      } else {
        addLog("ERROR", res.message || "Concurrent room join simulation failed");
        addToast(res.message || "Concurrent room join simulation failed", "error");
      }
      await refreshRooms();
      if (activeRoomId) await refreshRoomData(activeRoomId);
    } catch (err) {
      const message = (err as Error).message;
      addLog("ERROR", message);
      addToast(message, "error");
    }
  };

  const resetSimulationState = async () => {
    try {
      const res = await requestJson<{ steps: string[]; success: boolean; message?: string }>("/api/simulations/reset", {
        method: "POST",
        body: JSON.stringify({ queue_id: txn2QueueId ?? txn1QueueId ?? 1 }),
      });
      res.steps.forEach((step) => addLog("SYSTEM", step));
      if (res.success) {
        addToast("Simulation state reset", "success");
      } else {
        addLog("ERROR", res.message || "Reset failed");
        addToast(res.message || "Reset failed", "error");
      }
      await refreshRooms();
      if (activeRoomId) await refreshRoomData(activeRoomId);
      if (currentUserId) await refreshCurrentUserMembership(currentUserId);
    } catch (err) {
      const message = (err as Error).message;
      addLog("ERROR", message);
      addToast(message, "error");
    }
  };

  if (loading) {
    return <div className="min-h-screen bg-dark-bg text-gray-100 flex items-center justify-center">Loading BeatSync...</div>;
  }

  if (error) {
    return <div className="min-h-screen bg-dark-bg text-red-400 flex items-center justify-center">Backend error: {error}</div>;
  }

  return (
    <div className="min-h-screen bg-dark-bg text-gray-100 flex flex-col overflow-hidden">
      <header className="h-16 border-b border-dark-border glass flex items-center justify-between px-6 z-50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-neon-green rounded-lg flex items-center justify-center shadow-[0_0_15px_rgba(57,255,20,0.4)]">
            <Music className="text-black" size={24} />
          </div>
          <h1 className="text-xl font-bold tracking-tighter neon-text-green">BEATSYNC <span className="text-gray-500 font-normal">DBMS</span></h1>
        </div>
        <div className="flex items-center gap-6">
          <select
            value={currentUser?.UserID ?? ""}
            onChange={(e) => setCurrentUserId(Number(e.target.value))}
            className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm"
          >
            {users.map((u) => (
              <option key={u.UserID} value={u.UserID} className="text-black">
                {u.Name} (REP {u.ReputationScore})
              </option>
            ))}
          </select>
          <button
            onClick={() => setShowDebug((v) => !v)}
            className={`p-2 rounded-lg transition-colors ${showDebug ? "bg-neon-blue text-black" : "hover:bg-white/5 text-gray-400"}`}
          >
            <Database size={20} />
          </button>
        </div>
      </header>

      <main className="flex-1 flex overflow-hidden">
        <aside className="w-80 border-r border-dark-border bg-dark-card/50 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-dark-border">
            <h2 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-4 flex items-center gap-2">
              <Terminal size={14} /> System Console
            </h2>
            <div className="h-64 bg-black/40 rounded-lg p-3 font-mono text-[10px] overflow-y-auto scrollbar-hide flex flex-col gap-2 border border-white/5">
              {logs.length === 0 && <div className="text-gray-600 italic">Waiting for system events...</div>}
              {logs.map((log) => (
                <div key={log.id} className="flex flex-col">
                  <span className="text-gray-600">[{log.timestamp}]</span>
                  <span
                    className={`${log.type === "TRIGGER" ? "text-neon-purple" : ""} ${log.type === "TRANSACTION" ? "text-neon-blue" : ""} ${log.type === "ERROR" ? "text-red-400" : ""} ${log.type === "SYSTEM" ? "text-neon-green" : ""}`}
                  >
                    {log.message}
                  </span>
                </div>
              ))}
              <div ref={logEndRef} />
            </div>
          </div>

          <div className="flex-1 p-4 overflow-y-auto">
            <h2 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-4 flex items-center gap-2">
              <Zap size={14} /> DB Transaction Simulations
            </h2>
            <div className="space-y-3">
              <div className="p-3 rounded-xl border border-white/10 bg-white/5 space-y-2">
                <div className="text-[10px] text-gray-400 uppercase tracking-widest">Create User for Simulations</div>
                <input
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="New user name"
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs"
                />
                <button
                  onClick={() => void createDemoUser()}
                  className="w-full py-2 bg-white text-black rounded-lg text-xs font-semibold hover:bg-neon-green transition"
                >
                  Create User
                </button>
              </div>

              <div className="p-3 rounded-xl border border-white/10 bg-white/5 space-y-2">
                <div className="text-[10px] text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <Plus size={12} /> Create Room
                </div>
                <input
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder="Room name"
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs"
                />
                <select
                  value={newRoomZoneId ?? ""}
                  onChange={(e) => setNewRoomZoneId(Number(e.target.value))}
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-2 py-2 text-xs"
                  disabled={zones.length === 0}
                >
                  {zones.map((z) => (
                    <option key={z.ZoneID} value={z.ZoneID} className="text-black">
                      {z.ZoneName}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={newRoomCapacity}
                  onChange={(e) => setNewRoomCapacity(e.target.value)}
                  placeholder="Capacity"
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs"
                />
                <select
                  value={newRoomVisibility}
                  onChange={(e) => setNewRoomVisibility(e.target.value as "ZoneOnly" | "Global")}
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-2 py-2 text-xs"
                >
                  <option value="ZoneOnly" className="text-black">
                    Zone only
                  </option>
                  <option value="Global" className="text-black">
                    Global
                  </option>
                </select>
                <p className="text-[10px] text-gray-500">Host: {currentUser?.Name ?? "—"} (current user)</p>
                <button
                  onClick={() => void createRoom()}
                  disabled={zones.length === 0}
                  className="w-full py-2 bg-neon-green/20 border border-neon-green/40 text-neon-green rounded-lg text-xs font-semibold hover:bg-neon-green/30 transition disabled:opacity-40"
                >
                  Create Room
                </button>
              </div>

              <div className="p-3 rounded-xl border border-white/10 bg-white/5 space-y-2">
                <div className="text-[10px] text-gray-400 uppercase tracking-widest">Transaction 1: Normal Vote</div>
                <select
                  value={txn1RoomId ?? ""}
                  onChange={(e) => setTxn1RoomId(Number(e.target.value))}
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-2 py-2 text-xs"
                >
                  {rooms.map((room) => (
                    <option key={`t1r-${room.RoomID}`} value={room.RoomID} className="text-black">
                      Room {room.RoomID}: {room.RoomName}
                    </option>
                  ))}
                </select>
                <select
                  value={txn1QueueId ?? ""}
                  onChange={(e) => setTxn1QueueId(Number(e.target.value))}
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-2 py-2 text-xs"
                  disabled={txn1Queues.length === 0}
                >
                  {txn1Queues.length > 0 ? (
                    txn1Queues.map((item) => (
                      <option key={`t1q-${item.QueueID}`} value={item.QueueID} className="text-black">
                        Queue {item.QueueID}: {item.Title}
                      </option>
                    ))
                  ) : (
                    <option value="" className="text-black">
                      No queue items in this room
                    </option>
                  )}
                </select>
              </div>

              <div className="p-3 rounded-xl border border-white/10 bg-white/5 space-y-2">
                <div className="text-[10px] text-gray-400 uppercase tracking-widest">Transaction 2: Concurrent Votes</div>
                <select
                  value={txn2RoomId ?? ""}
                  onChange={(e) => setTxn2RoomId(Number(e.target.value))}
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-2 py-2 text-xs"
                >
                  {rooms.map((room) => (
                    <option key={`t2r-${room.RoomID}`} value={room.RoomID} className="text-black">
                      Room {room.RoomID}: {room.RoomName}
                    </option>
                  ))}
                </select>
                <select
                  value={txn2QueueId ?? ""}
                  onChange={(e) => setTxn2QueueId(Number(e.target.value))}
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-2 py-2 text-xs"
                  disabled={txn2Queues.length === 0}
                >
                  {txn2Queues.length > 0 ? (
                    txn2Queues.map((item) => (
                      <option key={`t2q-${item.QueueID}`} value={item.QueueID} className="text-black">
                        Queue {item.QueueID}: {item.Title}
                      </option>
                    ))
                  ) : (
                    <option value="" className="text-black">
                      No queue items in this room
                    </option>
                  )}
                </select>
              </div>

              <div className="p-3 rounded-xl border border-white/10 bg-white/5 space-y-2">
                <div className="text-[10px] text-gray-400 uppercase tracking-widest">Transaction 3: Concurrent Room Join</div>
                <select
                  value={txn3RoomId ?? ""}
                  onChange={(e) => setTxn3RoomId(Number(e.target.value))}
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-2 py-2 text-xs"
                >
                  {rooms.map((room) => (
                    <option key={`t3r-${room.RoomID}`} value={room.RoomID} className="text-black">
                      Room {room.RoomID}: {room.RoomName} (cap {room.Capacity})
                    </option>
                  ))}
                </select>
                <select value={txn3UserA ?? ""} onChange={(e) => setTxn3UserA(Number(e.target.value))} className="w-full bg-black/40 border border-white/10 rounded-lg px-2 py-2 text-xs">
                  {users.map((u) => <option key={`t3a-${u.UserID}`} value={u.UserID} className="text-black">Request A user: {u.Name}</option>)}
                </select>
                <select value={txn3UserB ?? ""} onChange={(e) => setTxn3UserB(Number(e.target.value))} className="w-full bg-black/40 border border-white/10 rounded-lg px-2 py-2 text-xs">
                  {users.map((u) => <option key={`t3b-${u.UserID}`} value={u.UserID} className="text-black">Request B user: {u.Name}</option>)}
                </select>
                <p className="text-[10px] text-gray-500">Result depends on current active count (e.g. 3/5 → both join, 4/5 → one joins).</p>
              </div>

              <button
                onClick={() => void runNormalVoteTransaction()}
                className="w-full py-3 bg-neon-blue/10 border border-neon-blue/30 text-neon-blue rounded-xl font-bold hover:bg-neon-blue/20 transition-all active:scale-95"
              >
                Upvote Track
              </button>
              <button
                onClick={() => void runConcurrentVotesSimulation()}
                className="w-full py-3 bg-neon-purple/10 border border-neon-purple/30 text-neon-purple rounded-xl font-bold hover:bg-neon-purple/20 transition-all active:scale-95"
              >
                Simulate Concurrent Votes (Lost Update)
              </button>
              <button
                onClick={() => void runConcurrentVotesLockedSimulation()}
                className="w-full py-3 bg-neon-purple/10 border border-neon-purple/60 text-neon-purple rounded-xl font-bold hover:bg-neon-purple/30 transition-all active:scale-95"
              >
                Simulate Concurrent Votes (With Lock)
              </button>
              <button
                onClick={() => void runConcurrentRoomJoinSimulation()}
                className="w-full py-3 bg-red-500/10 border border-red-400/30 text-red-300 rounded-xl font-bold hover:bg-red-500/20 transition-all active:scale-95"
              >
                Simulate Concurrent Room Join
              </button>
              <button
                onClick={() => void resetSimulationState()}
                className="w-full py-2.5 bg-white/5 border border-white/20 text-gray-200 rounded-xl font-semibold hover:bg-white/10 transition-all"
              >
                Reset Simulation State
              </button>
              <p className="text-[10px] text-gray-500">
                These run real DB transactions and log each SQL step in System Console.
              </p>
            </div>
          </div>
        </aside>

        <section className="flex-1 p-8 overflow-y-auto relative">
          <AnimatePresence mode="wait">
            {!activeRoomId ? (
              <motion.div key="dashboard" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="max-w-5xl mx-auto">
                <div className="flex justify-between items-end mb-8">
                  <div>
                    <h2 className="text-3xl font-bold mb-2">Discover Rooms</h2>
                    <p className="text-gray-400">Join a collaborative session backed by your database.</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {rooms.map((room) => (
                    <div
                      key={room.RoomID}
                      className={`glass p-6 rounded-2xl border transition-all group relative overflow-hidden ${room.Status === "Full" ? "border-red-500/30" : "hover:neon-border-green border-white/10"}`}
                    >
                      {isInRoom(room) && <div className="absolute top-0 left-0 bg-neon-blue text-black text-[10px] font-bold px-3 py-1 rounded-br-lg uppercase tracking-tighter">Joined</div>}
                      {room.Status === "Full" && <div className="absolute top-0 right-0 bg-red-500 text-white text-[10px] font-bold px-3 py-1 rounded-bl-lg uppercase tracking-tighter">Full</div>}
                      <div className="flex items-start justify-between mb-4">
                        <div className="w-12 h-12 bg-white/5 rounded-xl flex items-center justify-center">
                          <Music className="text-gray-400 group-hover:text-neon-green" size={24} />
                        </div>
                        <div className="text-right">
                          <div className="text-xs text-gray-500 font-mono">ID: {room.RoomID}</div>
                          <div className={`text-xs font-bold ${room.Status === "Full" ? "text-red-400" : "text-neon-green"}`}>
                            {room.ActiveParticipants} / {room.Capacity}
                          </div>
                        </div>
                      </div>
                      <h3 className="text-xl font-bold mb-1">{room.RoomName}</h3>
                      <p className="text-sm text-gray-500 mb-1">Host: {room.HostName}</p>
                      <p className="text-xs text-gray-500 mb-4">Zone: {room.ZoneName}</p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setActiveRoomId(room.RoomID)}
                          className="flex-1 py-2.5 rounded-xl border border-white/20 text-xs font-semibold text-gray-200 hover:bg-white/10 transition-all"
                        >
                          View Room
                        </button>
                        <button
                          onClick={() => (isInRoom(room) ? setActiveRoomId(room.RoomID) : void joinRoom(room.RoomID))}
                          disabled={room.Status === "Full" && !isInRoom(room)}
                          className={`flex-1 py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 transition-all ${room.Status === "Full" && !isInRoom(room) ? "bg-gray-800 text-gray-500 cursor-not-allowed" : isInRoom(room) ? "bg-neon-blue text-black hover:brightness-110" : "bg-white text-black hover:bg-neon-green"}`}
                        >
                          {isInRoom(room) ? "Enter Room" : "Join Room"} <ArrowRight size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            ) : (
              <motion.div key="room" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.05 }} className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-3 flex items-center justify-between mb-4">
                  <div className="flex items-center gap-4">
                    <button onClick={() => setActiveRoomId(null)} className="p-2 hover:bg-white/5 rounded-lg text-gray-400" title="Exit room view">
                      <LogOut size={24} />
                    </button>
                    <div>
                      <h2 className="text-3xl font-bold">{activeRoom?.RoomName}</h2>
                      <div className="flex items-center gap-3 text-sm text-gray-500">
                        <span className="flex items-center gap-1">
                          <Users size={14} /> {participants.length} / {activeRoom?.Capacity} Participants
                        </span>
                        <span>•</span>
                        <span className="text-neon-green">Active Session</span>
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => void leaveRoom()}
                    className="px-4 py-2 rounded-xl border border-red-500/40 text-red-400 hover:bg-red-500/10 font-semibold"
                  >
                    Leave Room
                  </button>
                </div>

                <div className="lg:col-span-2 space-y-6">
                  <div className="glass rounded-2xl p-6 border border-white/10">
                    <div className="flex items-center justify-between mb-6">
                      <h3 className="text-xl font-bold flex items-center gap-2">
                        <Music className="text-neon-blue" size={20} /> Up Next
                      </h3>
                      <span className="text-xs text-gray-500 font-mono">{queue.length} Tracks in Queue</span>
                    </div>
                    <div className="space-y-3">
                      {queue.length === 0 && (
                        <div className="py-12 text-center border-2 border-dashed border-white/5 rounded-xl">
                          <p className="text-gray-500">The queue is empty. Add some tracks!</p>
                        </div>
                      )}
                      {queue.map((item, index) => (
                        <motion.div key={item.QueueID} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-4 p-4 bg-white/5 rounded-xl border border-white/5 hover:border-white/20 transition-all">
                          <div className="w-10 h-10 bg-dark-bg rounded-lg flex items-center justify-center text-gray-500 font-bold">{index + 1}</div>
                          <div className="flex-1">
                            <h4 className="font-bold">{item.Title}</h4>
                            <p className="text-xs text-gray-500">{item.ArtistName}</p>
                          </div>
                          <div className="flex items-center gap-4">
                            <div className="flex items-center gap-1">
                              <button onClick={() => void voteTrack(item.QueueID, "Upvote")} className="p-2 hover:bg-neon-green/20 hover:text-neon-green rounded-lg transition-colors">
                                <ThumbsUp size={18} />
                              </button>
                              <span className="text-sm font-mono w-4 text-center">{item.Upvotes}</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button onClick={() => void voteTrack(item.QueueID, "Downvote")} className="p-2 hover:bg-red-500/20 hover:text-red-500 rounded-lg transition-colors">
                                <ThumbsDown size={18} />
                              </button>
                              <span className="text-sm font-mono w-4 text-center">{item.Downvotes}</span>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  </div>

                  <div className="glass rounded-2xl p-6 border border-white/10">
                    <h3 className="text-lg font-bold mb-4">Add to Queue</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {tracks.map((track) => (
                        <button
                          key={track.TrackID}
                          onClick={() => void addTrackToQueue(track.TrackID)}
                          className="flex items-center gap-3 p-3 bg-white/5 rounded-xl border border-white/5 hover:neon-border-blue transition-all text-left"
                        >
                          <div className="w-10 h-10 bg-neon-blue/20 rounded-lg flex items-center justify-center text-neon-blue">
                            <Plus size={20} />
                          </div>
                          <div>
                            <div className="text-sm font-bold">{track.Title}</div>
                            <div className="text-[10px] text-gray-500">{track.ArtistName}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                  <div className="glass rounded-2xl p-6 border border-white/10">
                    <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                      <Users size={18} className="text-neon-green" /> Participants
                    </h3>
                    <div className="space-y-3">
                      {participants.map((p) => (
                        <div key={p.UserID} className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-neon-green to-neon-blue flex items-center justify-center text-black font-bold text-xs">
                            {p.Name.charAt(0)}
                          </div>
                          <div className="flex-1">
                            <div className="text-sm font-medium">{p.Name}</div>
                            <div className="text-[10px] text-gray-500">Active Listener</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="glass rounded-2xl p-6 border border-white/10">
                    <h3 className="text-lg font-bold mb-4">Queue History</h3>
                    <div className="space-y-3 max-h-64 overflow-y-auto">
                      {roomHistory.length === 0 && <div className="text-xs text-gray-500">No removed tracks yet.</div>}
                      {roomHistory.map((h) => (
                        <div key={h.HistoryID} className="p-3 rounded-xl bg-white/5 border border-white/5">
                          <div className="text-sm font-semibold">{h.Title}</div>
                          <div className="text-[10px] text-gray-500 mb-1">{h.ArtistName}</div>
                          <div className="text-[10px] text-gray-400">Reason: {h.Reason || "N/A"}</div>
                          <div className="text-[10px] text-gray-400">
                            Votes: {h.FinalUpvotes} up / {h.FinalDownvotes} down
                          </div>
                          <div className="text-[10px] text-gray-500">
                            Removed: {new Date(h.RemovalTime).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {showDebug && (
              <motion.div initial={{ opacity: 0, x: 300 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 300 }} className="fixed top-16 right-0 bottom-0 w-96 glass border-l border-dark-border z-40 p-6 overflow-y-auto">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <Database className="text-neon-blue" size={20} /> DB State Panel
                  </h2>
                </div>
                <div className="space-y-8">
                  <div>
                    <h3 className="text-xs font-bold text-neon-blue uppercase mb-3">Table: Room</h3>
                    <div className="bg-black/40 rounded-lg overflow-hidden border border-white/5">
                      <table className="w-full text-[10px] text-left">
                        <thead className="bg-white/5 text-gray-400">
                          <tr>
                            <th className="p-2">ID</th>
                            <th className="p-2">Name</th>
                            <th className="p-2">Cap</th>
                            <th className="p-2">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rooms.map((r) => (
                            <tr key={r.RoomID} className="border-t border-white/5">
                              <td className="p-2">{r.RoomID}</td>
                              <td className="p-2">{r.RoomName}</td>
                              <td className="p-2">{r.Capacity}</td>
                              <td className="p-2">
                                <span className={r.Status === "Full" ? "text-red-400" : "text-neon-green"}>{r.Status}</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-neon-blue uppercase mb-3">Table: Queue</h3>
                    <div className="bg-black/40 rounded-lg overflow-hidden border border-white/5">
                      <table className="w-full text-[10px] text-left">
                        <thead className="bg-white/5 text-gray-400">
                          <tr>
                            <th className="p-2">ID</th>
                            <th className="p-2">Pos</th>
                            <th className="p-2">Up</th>
                            <th className="p-2">Down</th>
                          </tr>
                        </thead>
                        <tbody>
                          {queue.map((q) => (
                            <tr key={q.QueueID} className="border-t border-white/5">
                              <td className="p-2">{q.QueueID}</td>
                              <td className="p-2">{q.QueuePosition}</td>
                              <td className="p-2 text-neon-green">{q.Upvotes}</td>
                              <td className="p-2 text-red-400">{q.Downvotes}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </main>

      <footer className="h-8 border-t border-dark-border bg-black/80 flex items-center justify-between px-6 text-[10px] text-gray-500 font-mono">
        <div className="flex gap-4">
          <span className="flex items-center gap-1"><div className="w-1.5 h-1.5 bg-neon-green rounded-full" /> DB ENGINE: MYSQL</span>
          <span className="flex items-center gap-1"><div className="w-1.5 h-1.5 bg-neon-blue rounded-full" /> API: FLASK</span>
        </div>
        <div>DBMS PROJECT • {new Date().toLocaleDateString()}</div>
      </footer>

      <div className="fixed bottom-12 right-6 z-[100] flex flex-col gap-3 items-end pointer-events-none">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 100, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className={`px-6 py-4 rounded-2xl glass border shadow-2xl flex items-center gap-3 pointer-events-auto ${toast.type === "trigger" ? "border-neon-purple/50 text-neon-purple" : ""} ${toast.type === "error" ? "border-red-500/50 text-red-400" : ""} ${toast.type === "success" ? "border-neon-green/50 text-neon-green" : ""}`}
            >
              {toast.type === "trigger" && <Zap size={20} />}
              {toast.type === "error" && <ShieldAlert size={20} />}
              {toast.type === "success" && <CheckCircle2 size={20} />}
              <span className="font-bold text-sm">{toast.message}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
