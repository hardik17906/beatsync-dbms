import React, { useEffect, useMemo, useState } from "react";
import type { PageKey } from "./components/Layout/Sidebar";
import { Sidebar } from "./components/Layout/Sidebar";
import { BottomNav } from "./components/Layout/BottomNav";
import { TopBar } from "./components/Layout/TopBar";
import { UserSelector } from "./components/UserSelector";
import { ToastStack } from "./components/UI/Toast";
import { AppProvider, type ToastType } from "./context/AppContext";
import { ProfileSheetProvider, useProfileSheet } from "./context/ProfileSheetContext";
import { api } from "./api";
import type { Room, Track, User, Zone } from "./types";
import { RoomsPage } from "./pages/RoomsPage";
import { MyRoomPage } from "./pages/MyRoomPage";
import { TracksPage } from "./pages/TracksPage";
import { HistoryPage } from "./pages/HistoryPage";
import { SimulationsPage } from "./pages/SimulationsPage";
import { MapPage } from "./pages/MapPage";
import { UserProfileSheet } from "./components/UserProfileSheet";
import { AnimatePresence, motion } from "motion/react";

type ToastState = { id: string; message: string; type: ToastType };

const STORAGE_KEY = "selectedUserId";

export function AppRoot() {
  const [currentPage, setCurrentPage] = useState<PageKey>("rooms");

  const [users, setUsers] = useState<User[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);

  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<number | null>(null);

  const [isUserSelectorOpen, setIsUserSelectorOpen] = useState(false);

  const selectedUser = useMemo(() => users.find((u) => u.UserID === selectedUserId) ?? null, [users, selectedUserId]);
  const activeRoomName = useMemo(() => {
    if (activeRoomId == null) return null;
    return rooms.find((r) => r.RoomID === activeRoomId)?.RoomName ?? null;
  }, [rooms, activeRoomId]);

  const [toasts, setToasts] = useState<ToastState[]>([]);
  const pushToast = (message: string, type: ToastType = "success") => {
    const id = Math.random().toString(36).slice(2, 10);
    setToasts((prev) => {
      const next = [...prev, { id, message, type }];
      return next.slice(-3);
    });
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  };

  const refreshRooms = async () => {
    const list = await api.rooms.list();
    setRooms(list as Room[]);
  };

  // Initial load + user restore
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        const parsed = stored ? Number(stored) : NaN;
        setSelectedUserId(Number.isFinite(parsed) ? parsed : null);

        const [usersRes, roomsRes, tracksRes, zonesRes] = await Promise.all([
          api.users.list(),
          api.rooms.list(),
          api.tracks.list(),
          api.zones.list(),
        ]);
        if (cancelled) return;
        setUsers(usersRes as any);
        setRooms(roomsRes as any);
        setTracks(tracksRes as any);
        setZones(zonesRes as any);

        const finalUsers = usersRes as any[];
        const restoredUserId = Number.isFinite(parsed) ? (parsed as number) : null;
        const hasRestored = restoredUserId != null && finalUsers.some((u) => u.UserID === restoredUserId);
        if (!hasRestored) {
          setSelectedUserId(null);
          setIsUserSelectorOpen(true);
          setActiveRoomId(null);
          return;
        }

        if (restoredUserId != null) {
          const membership = await api.users.activeRoom(restoredUserId);
          if (cancelled) return;
          setActiveRoomId(membership.room_id);
          setIsUserSelectorOpen(false);
        }
      } catch (e) {
        pushToast((e as Error).message || "Failed to load app data", "error");
      } finally {
        if (!cancelled) setInitialLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  // When selected user changes, re-sync active room
  useEffect(() => {
    if (selectedUserId == null) {
      setActiveRoomId(null);
      return;
    }

    localStorage.setItem(STORAGE_KEY, String(selectedUserId));
    let cancelled = false;
    const run = async () => {
      try {
        const membership = await api.users.activeRoom(selectedUserId);
        if (cancelled) return;
        setActiveRoomId(membership.room_id);
      } catch (e) {
        if (cancelled) return;
        pushToast((e as Error).message || "Failed to load active room", "error");
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [selectedUserId]);

  const appContextValue = useMemo(
    () => ({
      users,
      rooms,
      selectedUserId,
      selectedUser,
      setSelectedUserId: (id: number) => {
        setSelectedUserId(id);
        setIsUserSelectorOpen(false);
      },
      activeRoomId,
      setActiveRoomId,
      isUserSelectorOpen,
      setIsUserSelectorOpen,
      pushToast,
    }),
    [users, rooms, selectedUserId, selectedUser, activeRoomId, isUserSelectorOpen],
  );

  if (initialLoading) {
    return (
      <div className="min-h-screen bg-dark-bg text-gray-100 flex items-center justify-center">
        <div className="glass rounded-2xl p-8 border border-white/10 text-center">
          <div className="text-4xl mb-3">🎵</div>
          <div className="font-bold">Loading BeatSync…</div>
          <div className="text-sm text-gray-400 mt-1">Fetching rooms, tracks, and zones from DB.</div>
          <div className="mt-4 h-2 w-64 bg-white/5 rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-purple-500/60"
              initial={{ x: "-100%" }}
              animate={{ x: "100%" }}
              transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
            />
          </div>
        </div>
      </div>
    );
  }

  const handleViewRoomFromProfile = async (roomId: number) => {
    // View only — just navigate to the room page without joining
    setCurrentPage("room");
    // Also set activeRoomId so MyRoomPage shows the room if user is already in it
    if (selectedUserId != null) {
      try {
        const membership = await api.users.activeRoom(selectedUserId);
        setActiveRoomId(membership.room_id);
      } catch { /* silent */ }
    }
  };

  const handleJumpToRoomFromProfile = async (roomId: number) => {
    if (selectedUserId == null) {
      setIsUserSelectorOpen(true);
      return;
    }
    try {
      if (activeRoomId != null && activeRoomId !== roomId) {
        await api.rooms.leave({ user_id: selectedUserId, room_id: activeRoomId });
        setActiveRoomId(null);
      }
      if (activeRoomId !== roomId) {
        await api.rooms.join({ user_id: selectedUserId, room_id: roomId });
      }
      const membership = await api.users.activeRoom(selectedUserId);
      setActiveRoomId(membership.room_id);
      await refreshRooms();
      setCurrentPage("room");
    } catch (e) {
      pushToast((e as Error).message || "Failed to join room", "error");
    }
  };

  return (
    <AppProvider {...appContextValue}>
      <ProfileSheetProvider>
        <AppShellWithProfile
          currentPage={currentPage}
          setCurrentPage={setCurrentPage}
          rooms={rooms}
          zones={zones}
          tracks={tracks}
          selectedUser={selectedUser}
          activeRoomName={activeRoomName}
          users={users}
          toasts={toasts}
          onDismissToast={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
          isUserSelectorOpen={isUserSelectorOpen}
          setIsUserSelectorOpen={setIsUserSelectorOpen}
          selectedUserId={selectedUserId}
          onSelectUser={(id) => {
            setSelectedUserId(id);
            setIsUserSelectorOpen(false);
          }}
          onViewRoom={handleViewRoomFromProfile}
          onJumpToRoom={handleJumpToRoomFromProfile}
          refreshRooms={refreshRooms}
        />
      </ProfileSheetProvider>
    </AppProvider>
  );
}

function AppShellWithProfile(props: {
  currentPage: PageKey;
  setCurrentPage: (p: PageKey) => void;
  rooms: Room[];
  zones: Zone[];
  tracks: Track[];
  selectedUser: User | null;
  activeRoomName: string | null;
  users: User[];
  toasts: { id: string; message: string; type: ToastType }[];
  onDismissToast: (id: string) => void;
  isUserSelectorOpen: boolean;
  setIsUserSelectorOpen: (open: boolean) => void;
  selectedUserId: number | null;
  onSelectUser: (id: number) => void;
  onViewRoom: (roomId: number) => void;
  onJumpToRoom: (roomId: number) => void;
  refreshRooms: () => Promise<void>;
}) {
  const { isOpen, profileUserId, closeProfile } = useProfileSheet();

  return (
    <div className="min-h-screen bg-dark-bg text-gray-100">
      <TopBar
        selectedUser={props.selectedUser}
        onOpenUserSelector={() => props.setIsUserSelectorOpen(true)}
        activeRoomName={props.activeRoomName}
      />

      <div className="flex">
        <Sidebar
          currentPage={props.currentPage}
          onNavigate={(key) => {
            props.setCurrentPage(key);
          }}
        />

        <main className="flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={props.currentPage}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              {props.currentPage === "rooms" && (
                <RoomsPage rooms={props.rooms} zones={props.zones} onNavigate={props.setCurrentPage} refreshRooms={props.refreshRooms} />
              )}
              {props.currentPage === "room" && <MyRoomPage tracks={props.tracks} onNavigate={props.setCurrentPage} />}
              {props.currentPage === "tracks" && <TracksPage tracks={props.tracks} onNavigate={props.setCurrentPage} />}
              {props.currentPage === "history" && <HistoryPage onNavigate={props.setCurrentPage} />}
              {props.currentPage === "map" && <MapPage onNavigate={props.setCurrentPage} />}
              {props.currentPage === "simulations" && <SimulationsPage onNavigate={props.setCurrentPage} />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <BottomNav currentPage={props.currentPage} onNavigate={props.setCurrentPage} />

      <UserSelector
        isOpen={props.isUserSelectorOpen}
        users={props.users}
        selectedUserId={props.selectedUserId}
        onSelect={(id) => props.onSelectUser(id)}
        onRequestClose={() => props.setIsUserSelectorOpen(false)}
      />

      <ToastStack toasts={props.toasts} onDismiss={props.onDismissToast} />

      <UserProfileSheet
        isOpen={isOpen}
        userId={profileUserId}
        onClose={closeProfile}
        onViewRoom={props.onViewRoom}
        onJumpToRoom={props.onJumpToRoom}
      />
    </div>
  );
}

