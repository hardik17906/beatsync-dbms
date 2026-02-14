import React from "react";
import { Database, Map, Music, Terminal, Users, Zap } from "lucide-react";
import type { PageKey } from "./Sidebar";

const navItems: Array<{ key: PageKey; label: string; Icon: React.ComponentType<{ size?: number; className?: string }> }> = [
  { key: "rooms", label: "Rooms", Icon: Users },
  { key: "room", label: "My Room", Icon: Music },
  { key: "tracks", label: "Tracks", Icon: Terminal },
  { key: "history", label: "History", Icon: Database },
  { key: "map", label: "Map", Icon: Map },
  { key: "simulations", label: "Simulations", Icon: Zap },
];

export function BottomNav(props: { currentPage: PageKey; onNavigate: (key: PageKey) => void }) {
  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-[80] border-t border-white/10 bg-black/40 backdrop-blur-md">
      <div className="flex justify-around py-2 px-3">
        {navItems.map((item) => {
          const active = item.key === props.currentPage;
          return (
            <button
              key={item.key}
              onClick={() => props.onNavigate(item.key)}
              className={`flex flex-col items-center gap-1 px-2 py-2 rounded-xl transition-all ${
                active ? "text-purple-300" : "text-gray-400 hover:text-gray-200"
              }`}
            >
              <item.Icon size={20} className={active ? "text-purple-300" : ""} />
              <span className="text-[10px] font-semibold">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

