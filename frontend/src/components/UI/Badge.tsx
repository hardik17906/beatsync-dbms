import React from "react";

export function Badge(props: {
  children: React.ReactNode;
  variant?: "success" | "warning" | "error" | "info" | "neutral";
  className?: string;
}) {
  const v = props.variant ?? "neutral";
  const base =
    v === "success"
      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
      : v === "warning"
        ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
        : v === "error"
          ? "bg-red-500/15 text-red-300 border-red-500/30"
          : v === "info"
            ? "bg-purple-500/15 text-purple-300 border-purple-500/30"
            : "bg-white/5 text-gray-200 border-white/10";

  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] ${base} ${props.className ?? ""}`}>
      {props.children}
    </span>
  );
}

