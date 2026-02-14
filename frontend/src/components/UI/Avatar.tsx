import React, { useMemo } from "react";

const colorClasses = [
  "bg-red-500/20 text-red-200",
  "bg-amber-500/20 text-amber-200",
  "bg-emerald-500/20 text-emerald-200",
  "bg-teal-500/20 text-teal-200",
  "bg-cyan-500/20 text-cyan-200",
  "bg-sky-500/20 text-sky-200",
  "bg-indigo-500/20 text-indigo-200",
  "bg-fuchsia-500/20 text-fuchsia-200",
];

function hashToIndex(input: string) {
  let h = 0;
  for (let i = 0; i < input.length; i++) h = (h * 31 + input.charCodeAt(i)) >>> 0;
  return h % colorClasses.length;
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  const first = parts[0][0] ?? "U";
  const second = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + second).toUpperCase();
}

export function Avatar(props: { name: string; sizePx?: number; onClick?: () => void }) {
  const { bgText, initials } = useMemo(() => {
    const idx = hashToIndex(props.name || "User");
    return { bgText: colorClasses[idx], initials: initialsOf(props.name || "User") };
  }, [props.name]);

  const size = props.sizePx ?? 40;
  return (
    <div
      className={`rounded-full border border-white/10 flex items-center justify-center font-bold`}
      style={{ width: size, height: size }}
      role={props.onClick ? "button" : undefined}
      tabIndex={props.onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (!props.onClick) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          props.onClick();
        }
      }}
      onClick={() => props.onClick?.()}
    >
      <div className={`w-full h-full rounded-full ${bgText} flex items-center justify-center`}>
        <span className="text-xs">{initials}</span>
      </div>
    </div>
  );
}

