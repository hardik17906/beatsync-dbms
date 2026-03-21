export const statusColors: Record<
  "Active" | "Full" | "Closed",
  { bg: string; text: string; border: string }
> = {
  Active: { bg: "bg-emerald-500/15", text: "text-emerald-300", border: "border-emerald-500/30" },
  Full: { bg: "bg-amber-500/15", text: "text-amber-300", border: "border-amber-500/30" },
  Closed: { bg: "bg-red-500/15", text: "text-red-300", border: "border-red-500/30" },
};

export const visibilityBadge = (visibility: "ZoneOnly" | "Global" | number) => {
  const val = visibility === 0 ? "ZoneOnly" : visibility === 1 ? "Global" : visibility;
  return val === "Global"
    ? "bg-purple-500/15 text-purple-300 border-purple-500/30"
    : "bg-sky-500/15 text-sky-300 border-sky-500/30";
};

export const genreColors: Record<string, string> = {
  Bollywood: "bg-pink-500/20 text-pink-300",
  Pop: "bg-blue-500/20 text-blue-300",
  Rock: "bg-red-500/20 text-red-300",
  EDM: "bg-purple-500/20 text-purple-300",
  Lofi: "bg-green-500/20 text-green-300",
};

export const genreColorClass = (genre: string | null | undefined) => {
  if (!genre) return "bg-white/5 text-gray-300 border border-white/10";
  return genreColors[genre] ?? "bg-white/5 text-gray-300 border border-white/10";
};

