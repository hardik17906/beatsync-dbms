import React, { useMemo, useState } from "react";
import type { PageKey } from "../components/Layout/Sidebar";
import type { Room, Zone } from "../types";
import { api } from "../api";
import { useAppContext } from "../context/AppContext";
import { RoomCard } from "../components/RoomCard";
import { Modal } from "../components/UI/Modal";
import { Skeleton } from "../components/UI/Skeleton";

export function RoomsPage(props: {
  rooms: Room[];
  zones: Zone[];
  onNavigate: (key: PageKey) => void;
  refreshRooms: () => Promise<void>;
}) {
  const ctx = useAppContext();
  const [statusFilter, setStatusFilter] = useState<"All" | "Active" | "Full" | "Closed">("All");
  const [visibilityFilter, setVisibilityFilter] = useState<"All" | "ZoneOnly" | "Global">("All");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "participants" | "capacityRemaining">("name");

  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [roomName, setRoomName] = useState("");
  const [zoneId, setZoneId] = useState<number | "">("");
  const [capacity, setCapacity] = useState<string>("5");
  const [visibility, setVisibility] = useState<"ZoneOnly" | "Global">("ZoneOnly");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = props.rooms.filter((r) => {
      const statusOk = statusFilter === "All" ? true : r.Status === statusFilter;
      const vis = r.VisibilityFlag === 1 ? "Global" : r.VisibilityFlag === 0 ? "ZoneOnly" : r.VisibilityFlag;
      const visibilityOk = visibilityFilter === "All" ? true : vis === visibilityFilter;
      const searchOk = !q ? true : r.RoomName.toLowerCase().includes(q);
      return statusOk && visibilityOk && searchOk;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === "name") return a.RoomName.localeCompare(b.RoomName);
      if (sortBy === "participants") return b.ActiveParticipants - a.ActiveParticipants;
      const ra = a.Capacity - a.ActiveParticipants;
      const rb = b.Capacity - b.ActiveParticipants;
      return rb - ra;
    });
    return sorted;
  }, [props.rooms, search, sortBy, statusFilter, visibilityFilter]);

  const ensureUser = () => {
    if (ctx.selectedUserId == null) {
      ctx.setIsUserSelectorOpen(true);
      return false;
    }
    return true;
  };

  const syncActiveRoom = async (userId: number) => {
    const membership = await api.users.activeRoom(userId);
    ctx.setActiveRoomId(membership.room_id);
  };

  const onJoinOrSwitch = async (room: Room) => {
    if (!ensureUser() || ctx.selectedUserId == null) return;
    if (room.Status !== "Active") {
      ctx.pushToast("Room is not available.", "error");
      return;
    }

    if (ctx.activeRoomId === room.RoomID) {
      ctx.pushToast("You're already in this room.", "info");
      props.onNavigate("room");
      return;
    }

    try {
      setSubmitting(true);
      if (ctx.activeRoomId != null) {
        await api.rooms.leave({ user_id: ctx.selectedUserId, room_id: ctx.activeRoomId });
        ctx.setActiveRoomId(null);
      }

      await api.rooms.join({ user_id: ctx.selectedUserId, room_id: room.RoomID });
      await syncActiveRoom(ctx.selectedUserId);
      await props.refreshRooms();
      ctx.pushToast(`Joined ${room.RoomName}!`, "success");
      props.onNavigate("room");
    } catch (e) {
      const msg = (e as Error).message || "Join failed";
      if (msg.includes("Room Full")) ctx.pushToast("Room is full!", "error");
      else ctx.pushToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const submitCreate = async () => {
    if (!ensureUser() || ctx.selectedUserId == null) return;
    const nextErrors: Record<string, string> = {};
    const name = roomName.trim();
    if (!name) nextErrors.roomName = "Room name is required.";
    if (name.length > 100) nextErrors.roomName = "Max 100 characters.";
    if (zoneId === "") nextErrors.zoneId = "Pick a zone.";
    const capNum = Number.parseInt(capacity, 10);
    if (!Number.isFinite(capNum) || capNum < 1 || capNum > 100) nextErrors.capacity = "Capacity must be 1-100.";
    if (!visibility) nextErrors.visibility = "Select visibility.";

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    try {
      setSubmitting(true);
      const res = await api.rooms.create({
        room_name: name,
        host_id: ctx.selectedUserId,
        zone_id: zoneId as number,
        capacity: capNum,
        visibility,
      });
      setCreateOpen(false);
      setRoomName("");
      setCapacity("5");
      setVisibility("ZoneOnly");
      setErrors({});

      await props.refreshRooms();
      await api.rooms.join({ user_id: ctx.selectedUserId, room_id: res.room_id });
      await syncActiveRoom(ctx.selectedUserId);
      await props.refreshRooms();
      ctx.pushToast(`Room created & joined: ${name}`, "success");
      props.onNavigate("room");
    } catch (e) {
      const msg = (e as Error).message || "Create room failed";
      if (msg.includes("Room Full")) ctx.pushToast("Room is full!", "error");
      else ctx.pushToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const empty = props.rooms.length === 0;

  return (
    <div className="max-w-7xl mx-auto pt-20 pb-24 px-4 sm:px-6">
      <div className="flex items-end justify-between mb-6">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight">Rooms</h2>
          <p className="text-sm text-gray-400 mt-1">Join zone-based sessions, queue tracks, and vote what plays next.</p>
        </div>
      </div>

      <div className="glass rounded-2xl p-4 border border-white/10 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="text-[11px] text-gray-400 uppercase font-bold tracking-widest">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="mt-2 w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm"
            >
              <option value="All">All</option>
              <option value="Active">Active</option>
              <option value="Full">Full</option>
              <option value="Closed">Closed</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] text-gray-400 uppercase font-bold tracking-widest">Visibility</label>
            <select
              value={visibilityFilter}
              onChange={(e) => setVisibilityFilter(e.target.value as any)}
              className="mt-2 w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm"
            >
              <option value="All">All</option>
              <option value="ZoneOnly">ZoneOnly</option>
              <option value="Global">Global</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="text-[11px] text-gray-400 uppercase font-bold tracking-widest">Search</label>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by room name…"
              className="mt-2 w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="text-sm text-gray-400">
            {filteredRooms.length} room{filteredRooms.length === 1 ? "" : "s"} found
          </div>
          <div>
            <label className="text-[11px] text-gray-400 uppercase font-bold tracking-widest">Sort</label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="mt-2 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm"
            >
              <option value="name">By name</option>
              <option value="participants">By participants</option>
              <option value="capacityRemaining">By capacity remaining</option>
            </select>
          </div>
        </div>
      </div>

      {empty ? (
        <div className="glass rounded-2xl p-10 text-center border border-white/10">
          <div className="text-4xl">🎶</div>
          <div className="mt-3 font-bold text-lg">No rooms found</div>
          <div className="text-sm text-gray-400 mt-1">Try widening your filters.</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredRooms.map((room) => {
            const isInRoom = ctx.activeRoomId === room.RoomID;
            const vis = room.VisibilityFlag === 1 ? "Global" : room.VisibilityFlag === 0 ? "ZoneOnly" : room.VisibilityFlag;
            const isAvailable = room.Status === "Active";
            const joinDisabled = !isAvailable;
            const title =
              room.Status === "Full" ? "Room is full" : room.Status === "Closed" ? "Room is closed" : room.Status;

            let actionLabel = "Join";
            let actionDisabled = joinDisabled;
            if (isInRoom) {
              actionLabel = "You're here";
              actionDisabled = true;
            } else if (ctx.activeRoomId != null) {
              actionLabel = "Switch Room";
              actionDisabled = !isAvailable;
            }

            return (
              <RoomCard
                key={room.RoomID}
                room={room}
                isInRoom={isInRoom}
                badgeText={isInRoom ? "You're here" : undefined}
                action={{
                  label: actionLabel,
                  disabled: actionDisabled,
                  onClick: () => {
                    if (actionDisabled) {
                      ctx.pushToast(title, "error");
                      return;
                    }
                    void onJoinOrSwitch(room);
                  },
                }}
              />
            );
          })}
        </div>
      )}

      {/* Floating create button */}
      <button
        onClick={() => {
          if (!ensureUser()) return;
          setCreateOpen(true);
        }}
        className="fixed bottom-24 right-5 sm:right-8 lg:right-8 z-[90] px-5 py-3 rounded-2xl bg-purple-500 text-black font-extrabold shadow-[0_0_35px_rgba(124,58,237,0.35)] hover:brightness-110 transition-all"
      >
        + Create Room
      </button>

      <Modal isOpen={createOpen} title="Create Room" onClose={() => setCreateOpen(false)} sizeClassName="max-w-2xl">
        <div className="space-y-4">
          <div>
            <label className="text-sm font-bold">Room Name</label>
            <input
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="e.g. Chill Beats"
              className="mt-2 w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm"
            />
            {errors.roomName && <div className="text-xs text-red-300 mt-1">{errors.roomName}</div>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-bold">Zone</label>
              <select
                value={zoneId}
                onChange={(e) => setZoneId(e.target.value === "" ? "" : Number(e.target.value))}
                className="mt-2 w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm"
              >
                <option value="">Select zone…</option>
                {props.zones.map((z) => (
                  <option key={z.ZoneID} value={z.ZoneID}>
                    {z.ZoneName}
                  </option>
                ))}
              </select>
              {errors.zoneId && <div className="text-xs text-red-300 mt-1">{errors.zoneId}</div>}
            </div>
            <div>
              <label className="text-sm font-bold">Capacity</label>
              <input
                type="number"
                min={1}
                max={100}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="mt-2 w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm"
              />
              {errors.capacity && <div className="text-xs text-red-300 mt-1">{errors.capacity}</div>}
            </div>
          </div>

          <div>
            <div className="text-sm font-bold mb-2">Visibility</div>
            <div className="flex gap-3">
              <label className="flex items-center gap-2 px-4 py-2 rounded-xl border border-white/10 bg-white/5 cursor-pointer">
                <input
                  type="radio"
                  checked={visibility === "ZoneOnly"}
                  onChange={() => setVisibility("ZoneOnly")}
                />
                <span className="text-sm font-semibold">ZoneOnly</span>
              </label>
              <label className="flex items-center gap-2 px-4 py-2 rounded-xl border border-white/10 bg-white/5 cursor-pointer">
                <input
                  type="radio"
                  checked={visibility === "Global"}
                  onChange={() => setVisibility("Global")}
                />
                <span className="text-sm font-semibold">Global</span>
              </label>
            </div>
            {errors.visibility && <div className="text-xs text-red-300 mt-1">{errors.visibility}</div>}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              className="px-4 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition"
              onClick={() => setCreateOpen(false)}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              className="px-5 py-2 rounded-xl bg-purple-500 text-black font-extrabold hover:brightness-110 transition disabled:opacity-60"
              onClick={() => void submitCreate()}
              disabled={submitting}
            >
              {submitting ? "Creating…" : "Create"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

