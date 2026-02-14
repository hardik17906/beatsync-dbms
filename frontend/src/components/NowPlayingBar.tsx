import React, { useState } from "react";
import { SkipForward, ThumbsDown, ThumbsUp } from "lucide-react";
import { motion } from "motion/react";
import type { QueueItem } from "../types";
import { api } from "../api";
import { useProfileSheet } from "../context/ProfileSheetContext";

function EqBars() {
  return (
    <div className="flex items-end gap-[3px] h-5">
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="w-1 rounded-sm bg-purple-400"
          animate={{ height: ["6px", "18px", "8px", "14px", "6px"] }}
          transition={{
            duration: 0.9,
            repeat: Infinity,
            delay: i * 0.18,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}

export function NowPlayingBar(props: {
  track: QueueItem;
  roomId: number;
  userId: number;
  onSkipped: () => void;
}) {
  const { openProfile } = useProfileSheet();
  const [skipping, setSkipping] = useState(false);

  const onSkip = async () => {
    setSkipping(true);
    try {
      await api.queue.skip({
        queue_id: props.track.QueueID,
        room_id: props.roomId,
        user_id: props.userId,
      });
      props.onSkipped();
    } finally {
      setSkipping(false);
    }
  };

  return (
    <div className="mt-4 p-4 rounded-2xl border border-purple-500/30 bg-purple-500/10 flex items-center gap-4">
      <EqBars />

      <div className="flex-1 min-w-0">
        <div className="text-[10px] text-purple-300 font-extrabold uppercase tracking-widest mb-0.5">
          Now Playing
        </div>
        <div className="font-extrabold truncate">{props.track.Title}</div>
        <div className="text-xs text-gray-400 truncate">{props.track.ArtistName}</div>
        <div className="text-[11px] text-gray-500 mt-1">
          Added by{" "}
          <button
            onClick={() => {
              if (props.track.AddedByUserID != null) openProfile(props.track.AddedByUserID);
            }}
            disabled={props.track.AddedByUserID == null}
            className="text-gray-200 font-semibold underline decoration-transparent hover:decoration-purple-300/60 hover:text-purple-300 transition-colors"
          >
            {props.track.AddedBy}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-1 text-sm font-mono">
          <ThumbsUp size={14} className="text-emerald-400" />
          <span className="text-emerald-300">{props.track.Upvotes}</span>
        </div>
        <div className="flex items-center gap-1 text-sm font-mono">
          <ThumbsDown size={14} className="text-red-400" />
          <span className="text-red-300">{props.track.Downvotes}</span>
        </div>
        <button
          onClick={() => void onSkip()}
          disabled={skipping}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-xs font-extrabold transition disabled:opacity-50"
        >
          <SkipForward size={14} />
          Skip
        </button>
      </div>
    </div>
  );
}
