import React from "react";
import { Database, Map, Music, Terminal, Users, Zap } from "lucide-react";

export type PageKey = "rooms" | "room" | "tracks" | "history" | "simulations" | "map";

const navItems: Array<{ key: PageKey; label: string; Icon: React.ComponentType<{ size?: number; className?: string }> }> = [
  { key: "rooms", label: "Rooms", Icon: Users },
  { key: "room", label: "My Room", Icon: Music },
  { key: "tracks", label: "Tracks", Icon: Terminal },
  { key: "history", label: "History", Icon: Database },
  { key: "map", label: "Explorer Map", Icon: Map },
  { key: "simulations", label: "Simulations", Icon: Zap },
];

export function Sidebar(props: {
  currentPage: PageKey;
  onNavigate: (key: PageKey) => void;
}) {
  return (
    <aside className="hidden md:flex md:flex-col md:w-20 lg:w-80 border-r border-white/10 bg-dark-card/50">
      <div className="p-4 border-b border-white/10">
        <div className="text-xs font-bold text-gray-500 uppercase tracking-widest hidden lg:block">BeatSync</div>
        <div className="text-sm font-bold neon-text-green mt-1 hidden lg:block">Music Room</div>
        <div className="w-10 h-10 mx-auto rounded-xl bg-purple-500/20 flex items-center justify-center shadow-[0_0_18px_rgba(124,58,237,0.35)] md:block lg:hidden">
          <span className="text-purple-300 font-extrabold">♪</span>
        </div>
      </div>

      <nav className="p-3 flex flex-col gap-1 flex-1">
        {navItems.map((item) => {
          const active = item.key === props.currentPage;
          return (
            <button
              key={item.key}
              onClick={() => props.onNavigate(item.key)}
              className={`text-left px-3 py-3 rounded-xl transition-all flex items-center gap-3 border ${
                active ? "border-purple-500/40 bg-purple-500/10" : "border-transparent hover:bg-white/5"
              }`}
            >
              <item.Icon size={18} className={active ? "text-purple-300" : "text-gray-300"} />
              <span className="font-semibold hidden lg:inline">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 text-[11px] text-gray-500">
        Tip: switch users to join different rooms.
      </div>
    </aside>
  );
}

