import React, { useEffect, useMemo, useState } from "react";
import { Clock, TrendingDown, TrendingUp } from "lucide-react";
import { api } from "../api";
import { Badge } from "../components/UI/Badge";
import { timeAgo } from "../utils/formatters";
import { useAppContext } from "../context/AppContext";
import type { PageKey } from "../components/Layout/Sidebar";
import { Skeleton } from "../components/UI/Skeleton";

type GlobalHistoryItem = {
  HistoryID: number;
  RoomName: string;
  Title: string;
  FinalUpvotes: number;
  FinalDownvotes: number;
  Reason: string | null;
  RemovalTime: string;
};

export function HistoryPage(props: { onNavigate: (key: PageKey) => void }) {
  const ctx = useAppContext();
  const [history, setHistory] = useState<GlobalHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetch = async () => {
    const h = await api.history.global();
    setHistory(h as GlobalHistoryItem[]);
  };

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      try {
        await fetch();
      } catch (e) {
        if (cancelled) return;
        ctx.pushToast((e as Error).message || "Failed to load history", "error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();

    const id = window.setInterval(() => {
      void run();
    }, 30000);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = useMemo(() => {
    return history;
  }, [history]);

  return (
    <div className="max-w-7xl mx-auto pt-20 pb-24 px-4 sm:px-6">
      <div className="flex items-end justify-between mb-6">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight">Global Queue History</h2>
          <p className="text-sm text-gray-400 mt-1">Recent played/skipped/auto-removed events.</p>
        </div>
      </div>

      {loading ? (
        <div className="glass rounded-2xl p-4 border border-white/10">
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-16" />
            ))}
          </div>
        </div>
      ) : rows.length === 0 ? (
        <div className="glass rounded-2xl p-10 text-center border border-white/10">
          <div className="text-4xl">🕰️</div>
          <div className="mt-3 font-bold text-lg">No history yet</div>
          <div className="text-sm text-gray-400 mt-1">Try again in a few seconds.</div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-black/10">
          <div className="max-h-[66vh] overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-black/60 backdrop-blur-md text-gray-400 text-[11px] uppercase tracking-widest">
                <tr>
                  <th className="px-5 py-3 font-bold">Room</th>
                  <th className="px-5 py-3 font-bold">Track</th>
                  <th className="px-5 py-3 font-bold">Votes</th>
                  <th className="px-5 py-3 font-bold">Reason</th>
                  <th className="px-5 py-3 font-bold">Removed</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((h) => {
                  const reason = h.Reason || "";
                  const lc = reason.toLowerCase();
                  const variant = lc.includes("auto removed")
                    ? "error"
                    : lc.includes("skipped")
                      ? "warning"
                      : lc.includes("played")
                        ? "success"
                        : "neutral";
                  return (
                    <tr key={h.HistoryID} className="border-t border-white/5 hover:bg-white/5 transition-colors">
                      <td className="px-5 py-4 font-bold">{h.RoomName ?? "—"}</td>
                      <td className="px-5 py-4">
                        <div className="font-bold">{h.Title}</div>
                        <div className="text-xs text-gray-400 text-ellipsis overflow-hidden whitespace-nowrap">{/* Artist optional in response */}</div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                            <TrendingUp size={14} /> {h.FinalUpvotes}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-red-500/10 text-red-300 border border-red-500/20">
                            <TrendingDown size={14} /> {h.FinalDownvotes}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <Badge variant={variant as any}>{reason || "—"}</Badge>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <Clock size={14} className="text-gray-400" />
                          <span
                            className="font-mono text-gray-300"
                            title={`Removed at: ${new Date(h.RemovalTime).toLocaleString()}`}
                          >
                            {timeAgo(h.RemovalTime)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

