import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { Track } from "../types";
import { formatDuration } from "../utils/formatters";
import { genreColorClass } from "../utils/colors";
import type { PageKey } from "../components/Layout/Sidebar";

export function TracksPage(props: { tracks: Track[]; onNavigate: (key: PageKey) => void }) {
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"title" | "artist" | "duration" | "year">("title");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = !q
      ? props.tracks
      : props.tracks.filter((t) => {
          const titleOk = t.Title.toLowerCase().includes(q);
          const artistOk = t.ArtistName.toLowerCase().includes(q);
          const genreOk = (t.Genre ?? "").toLowerCase().includes(q);
          return titleOk || artistOk || genreOk;
        });

    list.sort((a, b) => {
      if (sortBy === "title") return a.Title.localeCompare(b.Title);
      if (sortBy === "artist") return a.ArtistName.localeCompare(b.ArtistName);
      if (sortBy === "duration") return (a.Duration ?? 0) - (b.Duration ?? 0);
      return (a.ReleaseYear ?? 0) - (b.ReleaseYear ?? 0);
    });
    return list;
  }, [props.tracks, query, sortBy]);

  return (
    <div className="max-w-7xl mx-auto pt-20 pb-24 px-4 sm:px-6">
      <div className="flex items-end justify-between mb-6">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight">Tracks Library</h2>
          <p className="text-sm text-gray-400 mt-1">Browse the full catalog (read-only reference).</p>
        </div>
      </div>

      <div className="glass rounded-2xl p-4 border border-white/10 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="md:col-span-2">
            <label className="text-[11px] text-gray-400 uppercase font-bold tracking-widest">Search</label>
            <div className="relative mt-2">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Title, artist, or genre…"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-10 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="text-[11px] text-gray-400 uppercase font-bold tracking-widest">Sort</label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="mt-2 w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm"
            >
              <option value="title">Title</option>
              <option value="artist">Artist</option>
              <option value="duration">Duration</option>
              <option value="year">Release Year</option>
            </select>
          </div>
          <div className="text-sm text-gray-500 font-mono">
            {filtered.length} track{filtered.length === 1 ? "" : "s"}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="glass rounded-2xl p-10 text-center border border-white/10">
          <div className="text-4xl">🎧</div>
          <div className="mt-3 font-bold text-lg">No tracks found</div>
          <div className="text-sm text-gray-400 mt-1">Try a different search.</div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-black/10">
          <div className="max-h-[66vh] overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-black/60 backdrop-blur-md text-gray-400 text-[11px] uppercase tracking-widest">
                <tr>
                  <th className="px-5 py-3 font-bold">Title</th>
                  <th className="px-5 py-3 font-bold">Artist</th>
                  <th className="px-5 py-3 font-bold hidden md:table-cell">Album</th>
                  <th className="px-5 py-3 font-bold">Genre</th>
                  <th className="px-5 py-3 font-bold">Duration</th>
                  <th className="px-5 py-3 font-bold hidden sm:table-cell">Year</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => (
                  <tr key={t.TrackID} className="border-t border-white/5 hover:bg-white/5 transition-colors">
                    <td className="px-5 py-4 font-bold">{t.Title}</td>
                    <td className="px-5 py-4 text-gray-300">{t.ArtistName}</td>
                    <td className="px-5 py-4 text-gray-400 hidden md:table-cell">{t.Album ?? "—"}</td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex px-2 py-1 rounded-full text-[11px] border ${genreColorClass(t.Genre)}`}>
                        {t.Genre ?? "—"}
                      </span>
                    </td>
                    <td className="px-5 py-4 font-mono text-gray-200">{formatDuration(t.Duration)}</td>
                    <td className="px-5 py-4 hidden sm:table-cell font-mono text-gray-400">{t.ReleaseYear ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

