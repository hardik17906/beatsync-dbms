import React from "react";
import { User } from "lucide-react";
import type { User as UserT } from "../types";
import { Modal } from "./UI/Modal";
import { Avatar } from "./UI/Avatar";

export function UserSelector(props: {
  isOpen: boolean;
  users: UserT[];
  selectedUserId: number | null;
  onSelect: (userId: number) => void;
  onRequestClose?: () => void;
}) {
  return (
    <Modal
      isOpen={props.isOpen}
      title="Select a user"
      onClose={() => props.onRequestClose?.()}
      sizeClassName="max-w-2xl"
    >
      <div className="space-y-3">
        <p className="text-sm text-gray-400">
          Demo mode: pick any user to join rooms, vote, and queue tracks.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto pr-1">
          {props.users.map((u) => {
            const active = u.UserID === props.selectedUserId;
            return (
              <button
                key={u.UserID}
                onClick={() => props.onSelect(u.UserID)}
                className={`text-left p-4 rounded-2xl border transition-all hover:brightness-110 ${
                  active ? "border-purple-500/60 bg-purple-500/10" : "border-white/10 bg-white/5"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Avatar name={u.Name} sizePx={42} />
                  <div className="flex-1">
                    <div className="font-bold">{u.Name}</div>
                    <div className="text-xs text-gray-400 font-mono">ID: {u.UserID}</div>
                    <div className="text-xs text-gray-500 mt-1">REP: {u.ReputationScore}</div>
                  </div>
                  {active && <User className="text-purple-300" size={20} />}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}

