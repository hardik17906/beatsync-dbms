import React from "react";

export function Skeleton(props: { className?: string; key?: React.Key }) {
  return <div className={`animate-pulse bg-white/5 rounded-xl border border-white/10 ${props.className ?? ""}`} />;
}

