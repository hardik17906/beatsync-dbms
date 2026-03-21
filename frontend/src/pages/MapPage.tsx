import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { RefreshCw, X, Users, Zap } from "lucide-react";
import { api } from "../api";
import type { MapUserPin, MapZoneData } from "../types";
import { useAppContext } from "../context/AppContext";
import { useProfileSheet } from "../context/ProfileSheetContext";
import type { PageKey } from "../components/Layout/Sidebar";

// ---------------------------------------------------------------------------
// Coordinate → SVG pixel helpers
// ---------------------------------------------------------------------------
const LAT_MIN = 18.88;
const LAT_MAX = 19.30;
const LNG_MIN = 72.78;
const LNG_MAX = 73.00;
const SVG_W = 1000;
const SVG_H = 700;

function toSvg(lat: number, lng: number): [number, number] {
  const x = ((lng - LNG_MIN) / (LNG_MAX - LNG_MIN)) * SVG_W;
  const y = SVG_H - ((lat - LAT_MIN) / (LAT_MAX - LAT_MIN)) * SVG_H;
  return [x, y];
}

// ---------------------------------------------------------------------------
// Avatar colour (mirrors Avatar.tsx)
// ---------------------------------------------------------------------------
const AVATAR_COLORS = [
  "#ef4444", "#f59e0b", "#10b981", "#14b8a6",
  "#06b6d4", "#0ea5e9", "#6366f1", "#d946ef",
];
function avatarColor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "U";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

// ---------------------------------------------------------------------------
// Vibe colour based on participant count
// ---------------------------------------------------------------------------
function vibeColor(total: number): { fill: string; stroke: string; label: string } {
  if (total >= 10) return { fill: "rgba(239,68,68,0.18)", stroke: "#ef4444", label: "High Energy" };
  if (total >= 5)  return { fill: "rgba(124,58,237,0.18)", stroke: "#7c3aed", label: "Vibing" };
  return { fill: "rgba(0,243,255,0.10)", stroke: "#00f3ff", label: "Chill" };
}

// ---------------------------------------------------------------------------
// Mini-card shown when a user pin is clicked
// ---------------------------------------------------------------------------
interface MiniCard {
  user: MapUserPin;
  svgX: number;
  svgY: number;
}

// ---------------------------------------------------------------------------
// MapPage
// ---------------------------------------------------------------------------
export function MapPage(props: { onNavigate: (key: PageKey) => void }) {
  const ctx = useAppContext();
  const { openProfile } = useProfileSheet();

  const [users, setUsers] = useState<MapUserPin[]>([]);
  const [zones, setZones] = useState<MapZoneData[]>([]);
  const [loading, setLoading] = useState(true);
  const [miniCard, setMiniCard] = useState<MiniCard | null>(null);
  const [joining, setJoining] = useState(false);
  const pollRef = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const fetchData = useCallback(async () => {
    try {
      const res = await api.map.data();
      setUsers(res.users as MapUserPin[]);
      setZones(res.zones as MapZoneData[]);
    } catch {
      // silent on poll failures
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
    pollRef.current = window.setInterval(() => void fetchData(), 15000);
    return () => {
      if (pollRef.current != null) window.clearInterval(pollRef.current);
    };
  }, [fetchData]);

  const handleJumpToRoom = async (roomId: number, roomName: string) => {
    if (ctx.selectedUserId == null) {
      ctx.setIsUserSelectorOpen(true);
      return;
    }
    setJoining(true);
    try {
      if (ctx.activeRoomId != null && ctx.activeRoomId !== roomId) {
        await api.rooms.leave({ user_id: ctx.selectedUserId, room_id: ctx.activeRoomId });
        ctx.setActiveRoomId(null);
      }
      if (ctx.activeRoomId !== roomId) {
        await api.rooms.join({ user_id: ctx.selectedUserId, room_id: roomId });
      }
      const membership = await api.users.activeRoom(ctx.selectedUserId);
      ctx.setActiveRoomId(membership.room_id);
      ctx.pushToast(`Jumped into ${roomName}!`, "success");
      setMiniCard(null);
      props.onNavigate("room");
    } catch (e) {
      ctx.pushToast((e as Error).message || "Join failed", "error");
    } finally {
      setJoining(false);
    }
  };

  // Convert SVG coords to viewBox-relative for mini-card positioning
  const handlePinClick = (user: MapUserPin, svgX: number, svgY: number) => {
    setMiniCard((prev) =>
      prev?.user.UserID === user.UserID ? null : { user, svgX, svgY }
    );
  };

  return (
    <div className="max-w-7xl mx-auto pt-20 pb-24 px-4 sm:px-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight">Explorer Map</h2>
          <p className="text-sm text-gray-400 mt-1">
            Live user positions across Mumbai zones. Click a pin to jump into their room.
          </p>
        </div>
        <button
          onClick={() => { setLoading(true); void fetchData(); }}
          className="flex items-center gap-2 px-4 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-sm font-bold transition"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 mb-4 text-xs font-semibold">
        <div className="flex items-center gap-1.5">
          <Zap size={12} className="text-amber-300" />
          <span className="text-gray-300">Pulsing ring = user in active room</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Users size={12} className="text-purple-300" />
          <span className="text-gray-300">Click any user pin to see their room</span>
        </div>
      </div>

      {/* SVG Map */}
      <div className="glass rounded-2xl border border-white/10 overflow-hidden relative">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 z-10 rounded-2xl">
            <div className="text-sm text-gray-300 font-semibold animate-pulse">Loading map data…</div>
          </div>
        )}

        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full h-auto"
          style={{ background: "#0d1117" }}
          onClick={(e) => {
            if ((e.target as SVGElement).tagName === "svg") setMiniCard(null);
          }}
        >
          <defs>
            <linearGradient id="seaGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={{ stopColor: "#0c4a6e", stopOpacity: 0.25 }} />
              <stop offset="100%" style={{ stopColor: "#082f49", stopOpacity: 0.4 }} />
            </linearGradient>
            <pattern id="cityPattern" x="0" y="0" width="80" height="80" patternUnits="userSpaceOnUse">
              <rect width="80" height="80" fill="none" />
              <rect x="0" y="0" width="40" height="40" fill="rgba(255,255,255,0.01)" />
              <rect x="40" y="40" width="40" height="40" fill="rgba(255,255,255,0.01)" />
            </pattern>
            <filter id="glow">
              <feGaussianBlur stdDeviation="3" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Arabian Sea (west coast) */}
          <path
            d={`M 0,0 L 0,${SVG_H} L ${SVG_W * 0.18},${SVG_H} Q ${SVG_W * 0.15},${SVG_H * 0.75} ${SVG_W * 0.16},${SVG_H * 0.5} T ${SVG_W * 0.19},${SVG_H * 0.2} L ${SVG_W * 0.2},0 Z`}
            fill="url(#seaGrad)"
            opacity={0.5}
          />

          {/* City blocks pattern */}
          <rect x="0" y="0" width={SVG_W} height={SVG_H} fill="url(#cityPattern)" />

          {/* Major highways (Western Express, Eastern Express, etc.) */}
          <line x1={SVG_W * 0.22} y1={0} x2={SVG_W * 0.26} y2={SVG_H} stroke="rgba(255,255,255,0.08)" strokeWidth={4} strokeLinecap="round" />
          <line x1={SVG_W * 0.42} y1={0} x2={SVG_W * 0.46} y2={SVG_H} stroke="rgba(255,255,255,0.08)" strokeWidth={4} strokeLinecap="round" />
          <line x1={SVG_W * 0.62} y1={0} x2={SVG_W * 0.58} y2={SVG_H} stroke="rgba(255,255,255,0.08)" strokeWidth={4} strokeLinecap="round" />
          <line x1={SVG_W * 0.78} y1={0} x2={SVG_W * 0.74} y2={SVG_H} stroke="rgba(255,255,255,0.07)" strokeWidth={3} strokeLinecap="round" />

          {/* Cross roads */}
          <line x1={0} y1={SVG_H * 0.25} x2={SVG_W} y2={SVG_H * 0.26} stroke="rgba(255,255,255,0.06)" strokeWidth={3} strokeLinecap="round" />
          <line x1={0} y1={SVG_H * 0.45} x2={SVG_W} y2={SVG_H * 0.44} stroke="rgba(255,255,255,0.06)" strokeWidth={3} strokeLinecap="round" />
          <line x1={0} y1={SVG_H * 0.65} x2={SVG_W} y2={SVG_H * 0.63} stroke="rgba(255,255,255,0.06)" strokeWidth={3} strokeLinecap="round" />

          {/* Neighborhood blocks (small rectangles scattered) */}
          {[
            [SVG_W * 0.3, SVG_H * 0.15, 30, 20],
            [SVG_W * 0.5, SVG_H * 0.2, 25, 25],
            [SVG_W * 0.7, SVG_H * 0.35, 35, 18],
            [SVG_W * 0.35, SVG_H * 0.5, 28, 22],
            [SVG_W * 0.55, SVG_H * 0.55, 32, 20],
            [SVG_W * 0.75, SVG_H * 0.7, 26, 24],
            [SVG_W * 0.4, SVG_H * 0.75, 30, 19],
            [SVG_W * 0.65, SVG_H * 0.85, 28, 21],
          ].map(([x, y, w, h], i) => (
            <rect
              key={`block-${i}`}
              x={x} y={y} width={w} height={h}
              fill="rgba(255,255,255,0.03)"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth={0.5}
              rx={2}
            />
          ))}

          {/* Subtle grid overlay */}
          {Array.from({ length: 21 }).map((_, i) => (
            <line
              key={`vg-${i}`}
              x1={(SVG_W / 20) * i} y1={0}
              x2={(SVG_W / 20) * i} y2={SVG_H}
              stroke="rgba(255,255,255,0.015)" strokeWidth={1}
            />
          ))}
          {Array.from({ length: 15 }).map((_, i) => (
            <line
              key={`hg-${i}`}
              x1={0} y1={(SVG_H / 14) * i}
              x2={SVG_W} y2={(SVG_H / 14) * i}
              stroke="rgba(255,255,255,0.015)" strokeWidth={1}
            />
          ))}

          {/* User pins */}
          {users.map((u) => {
            const [px, py] = toSvg(u.lat, u.lng);
            const color = avatarColor(u.Name);
            const inits = initials(u.Name);
            const isActive = u.active_room_id != null;
            const isSelected = miniCard?.user.UserID === u.UserID;

            return (
              <g
                key={u.UserID}
                style={{ cursor: "pointer" }}
                onClick={(e) => {
                  e.stopPropagation();
                  handlePinClick(u, px, py);
                }}
              >
                {/* Pulse ring for active users */}
                {isActive && (
                  <>
                    <circle
                      cx={px} cy={py} r={24}
                      fill="none"
                      stroke={color}
                      strokeWidth={2.5}
                      opacity={0.6}
                    >
                      <animate
                        attributeName="r"
                        values="20;32;20"
                        dur="2s"
                        repeatCount="indefinite"
                      />
                      <animate
                        attributeName="opacity"
                        values="0.7;0;0.7"
                        dur="2s"
                        repeatCount="indefinite"
                      />
                    </circle>
                    <circle
                      cx={px} cy={py} r={18}
                      fill="none"
                      stroke={color}
                      strokeWidth={1.5}
                      opacity={0.4}
                    >
                      <animate
                        attributeName="r"
                        values="16;24;16"
                        dur="2s"
                        repeatCount="indefinite"
                      />
                    </circle>
                  </>
                )}

                {/* Selection ring */}
                {isSelected && (
                  <circle
                    cx={px} cy={py} r={20}
                    fill="none"
                    stroke="white"
                    strokeWidth={2}
                    opacity={0.8}
                  />
                )}

                {/* Avatar circle */}
                <circle
                  cx={px} cy={py} r={16}
                  fill={color + "44"}
                  stroke={color}
                  strokeWidth={2.5}
                  filter="url(#glow)"
                />
                <text
                  x={px} y={py + 5}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight="900"
                  fill={color}
                  style={{ fontFamily: "sans-serif", pointerEvents: "none" }}
                >
                  {inits}
                </text>
              </g>
            );
          })}

          {/* Mini-card (foreignObject for rich HTML inside SVG) */}
          {miniCard && (() => {
            const { user, svgX, svgY } = miniCard;
            // Clamp so card stays inside viewBox
            const cardW = 200;
            const cardH = 110;
            const cx = Math.min(Math.max(svgX - cardW / 2, 4), SVG_W - cardW - 4);
            const cy = svgY - cardH - 22 < 4 ? svgY + 22 : svgY - cardH - 22;
            return (
              <foreignObject x={cx} y={cy} width={cardW} height={cardH}>
                <div
                  style={{
                    background: "rgba(26,26,36,0.97)",
                    border: "1px solid rgba(124,58,237,0.5)",
                    borderRadius: 14,
                    padding: "10px 12px",
                    boxShadow: "0 0 24px rgba(124,58,237,0.25)",
                    fontFamily: "sans-serif",
                    color: "#f3f4f6",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                    <span style={{ fontWeight: 800, fontSize: 13, color: avatarColor(user.Name) }}>
                      {user.Name}
                    </span>
                    <button
                      onClick={(e) => { e.stopPropagation(); setMiniCard(null); }}
                      style={{ background: "none", border: "none", color: "#9ca3af", cursor: "pointer", padding: 0, lineHeight: 1 }}
                    >
                      ✕
                    </button>
                  </div>

                  {user.active_room_name ? (
                    <>
                      <div style={{ fontSize: 10, color: "#9ca3af", marginBottom: 8 }}>
                        🎵 In: <span style={{ color: "#a78bfa", fontWeight: 700 }}>{user.active_room_name}</span>
                      </div>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleJumpToRoom(user.active_room_id!, user.active_room_name!);
                          }}
                          disabled={joining}
                          style={{
                            flex: 1,
                            padding: "5px 0",
                            borderRadius: 8,
                            background: "#7c3aed",
                            color: "#000",
                            fontWeight: 800,
                            fontSize: 11,
                            border: "none",
                            cursor: joining ? "not-allowed" : "pointer",
                            opacity: joining ? 0.6 : 1,
                          }}
                        >
                          {joining ? "Joining…" : "Jump to Room"}
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); openProfile(user.UserID); setMiniCard(null); }}
                          style={{
                            padding: "5px 8px",
                            borderRadius: 8,
                            background: "rgba(255,255,255,0.08)",
                            color: "#d1d5db",
                            fontWeight: 700,
                            fontSize: 11,
                            border: "1px solid rgba(255,255,255,0.12)",
                            cursor: "pointer",
                          }}
                        >
                          Profile
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div style={{ fontSize: 10, color: "#6b7280", marginBottom: 8 }}>Not in any room</div>
                      <button
                        onClick={(e) => { e.stopPropagation(); openProfile(user.UserID); setMiniCard(null); }}
                        style={{
                          width: "100%",
                          padding: "5px 0",
                          borderRadius: 8,
                          background: "rgba(255,255,255,0.08)",
                          color: "#d1d5db",
                          fontWeight: 700,
                          fontSize: 11,
                          border: "1px solid rgba(255,255,255,0.12)",
                          cursor: "pointer",
                        }}
                      >
                        View Profile
                      </button>
                    </>
                  )}
                </div>
              </foreignObject>
            );
          })()}
        </svg>
      </div>

      {/* Stats bar */}
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="glass rounded-xl p-3 border border-white/10 text-center">
          <div className="text-2xl font-extrabold text-amber-300">{users.length}</div>
          <div className="text-[11px] text-gray-400 mt-0.5 uppercase tracking-widest font-bold">Total Users</div>
        </div>
        <div className="glass rounded-xl p-3 border border-white/10 text-center">
          <div className="text-2xl font-extrabold text-emerald-300">
            {users.filter((u) => u.active_room_id != null).length}
          </div>
          <div className="text-[11px] text-gray-400 mt-0.5 uppercase tracking-widest font-bold">In Active Rooms</div>
        </div>
      </div>
    </div>
  );
}
