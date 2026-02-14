import React from "react";
import { Music2, UserRound } from "lucide-react";
import { Avatar } from "../UI/Avatar";
import type { PageKey } from "./Sidebar";
import type { User } from "../../types";

export function TopBar(props: {
  selectedUser: User | null;
  onOpenUserSelector: () => void;
  activeRoomName: string | null;
}) {
  return (
    <header className="h-16 border-b border-white/10 bg-black/30 backdrop-blur-md fixed top-0 left-0 right-0 z-[60]">
      <div className="h-full px-4 sm:px-6 flex items-center justify-between max-w-7xl mx-auto">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-purple-500/20 rounded-xl flex items-center justify-center shadow-[0_0_18px_rgba(124,58,237,0.35)]">
            <Music2 size={22} className="text-purple-300" />
          </div>
          <div>
            <div className="text-base sm:text-lg font-extrabold tracking-tight">
              <span className="text-white">🎵</span> BeatSync
            </div>
            <div className="text-[10px] text-gray-500 font-mono -mt-0.5">DBMS Music Room</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {props.activeRoomName && (
            <div className="hidden md:flex items-center gap-2 px-3 py-2 rounded-xl glass border border-white/10">
              <div className="w-2 h-2 rounded-full bg-emerald-400/90 shadow-[0_0_12px_rgba(52,211,153,0.45)]" />
              <span className="text-sm font-semibold">{props.activeRoomName}</span>
            </div>
          )}

          <button
            onClick={props.onOpenUserSelector}
            className="px-3 py-2 rounded-xl glass border border-white/10 flex items-center gap-3 hover:bg-white/5 transition-colors"
          >
            {props.selectedUser ? (
              <>
                <Avatar name={props.selectedUser.Name} sizePx={30} />
                <span className="text-sm font-semibold">{props.selectedUser.Name}</span>
                <span className="hidden sm:inline-flex text-[11px] text-gray-400 font-mono">REP {props.selectedUser.ReputationScore}</span>
              </>
            ) : (
              <>
                <UserRound size={18} className="text-gray-400" />
                <span className="text-sm font-semibold text-gray-300">Select user</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}

