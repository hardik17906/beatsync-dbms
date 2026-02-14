import React from "react";
import type { Room } from "../types";
import { Badge } from "./UI/Badge";
import { statusColors, visibilityBadge } from "../utils/colors";
import { useProfileSheet } from "../context/ProfileSheetContext";

export function RoomCard(props: {
  room: Room;
  isInRoom: boolean;
  action: { label: string; onClick: () => void; disabled?: boolean };
  badgeText?: string;
  key?: React.Key;
}) {
  const { room } = props;
  const { openProfile } = useProfileSheet();
  const status = statusColors[room.Status];
  const pct = room.Capacity ? Math.min(100, (room.ActiveParticipants / room.Capacity) * 100) : 0;

  return (
    <div
      className={`glass p-6 rounded-2xl border transition-all group relative overflow-hidden ${
        room.Status === "Full" ? "border-red-500/30" : "hover:border-white/20"
      }`}
    >
      {props.badgeText && (
        <div className="absolute top-0 left-0 bg-purple-500 text-black text-[10px] font-bold px-3 py-1 rounded-br-lg uppercase tracking-tighter">
          {props.badgeText}
        </div>
      )}

      <div className="flex items-start justify-between mb-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-sm font-bold">{room.RoomName}</span>
            <Badge variant="neutral" className={`border-white/10 ${status.bg} ${status.text} ${status.border}`}>
              <span className="font-semibold">{room.Status}</span>
            </Badge>
          </div>

          <div className="text-xs text-gray-500 mb-1">Zone: {room.ZoneName}</div>
          <div className="text-xs text-gray-500 mb-4">
            Host:{" "}
            <button
              onClick={() => openProfile(room.HostID)}
              className="text-inherit underline decoration-transparent hover:decoration-purple-300/60 hover:text-purple-300 transition-colors"
            >
              {room.HostName}
            </button>
          </div>
        </div>

        <div className="text-right">
          <div className="text-xs text-gray-500 font-mono">ID: {room.RoomID}</div>
          <div className="text-xs font-bold mt-1">
            <span className={room.Status === "Full" ? "text-red-300" : "text-purple-300"}>
              {room.ActiveParticipants} / {room.Capacity}
            </span>{" "}
            <span className="text-[11px] text-gray-500">👥</span>
          </div>
        </div>
      </div>

      <div className="w-full mb-4">
        <div className="h-2 bg-white/5 rounded-full overflow-hidden">
          <div
            className={`h-full ${room.Status === "Full" ? "bg-red-500/60" : "bg-purple-500/60"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="flex items-center gap-2 mb-5">
        <span className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] ${visibilityBadge(room.VisibilityFlag)}`}>
          {room.VisibilityFlag === "Global" || room.VisibilityFlag === 1 ? "Global" : "ZoneOnly"}
        </span>
      </div>

      <div className="flex gap-2">
        <button
          onClick={props.action.onClick}
          disabled={props.action.disabled}
          className={`flex-1 py-2.5 rounded-xl font-bold transition-all ${
            props.action.disabled
              ? "bg-gray-800 text-gray-500 cursor-not-allowed"
              : props.isInRoom
                ? "bg-purple-500 text-black hover:brightness-110"
                : room.Status === "Full"
                  ? "bg-gray-800 text-gray-500 cursor-not-allowed"
                  : "bg-white text-black hover:bg-purple-500/30"
          }`}
        >
          {props.action.label}
        </button>
      </div>
    </div>
  );
}

