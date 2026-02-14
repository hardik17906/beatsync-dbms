import React, { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";

export function Modal(props: {
  isOpen: boolean;
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
  sizeClassName?: string;
}) {
  useEffect(() => {
    if (!props.isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape") props.onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [props.isOpen, props.onClose]);

  return (
    <AnimatePresence>
      {props.isOpen && (
        <motion.div
          key="modal-overlay"
          className="fixed inset-0 z-[200] flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={props.onClose}
          />

          {/* Panel */}
          <motion.div
            key="modal-panel"
            className={`relative w-full glass rounded-2xl border border-white/10 shadow-2xl ${props.sizeClassName ?? "max-w-xl"}`}
            initial={{ scale: 0.97, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.97, y: 12, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
          >
            {props.title && (
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
                <h3 className="font-bold text-sm text-gray-100">{props.title}</h3>
                <button
                  onClick={props.onClose}
                  className="p-2 rounded-lg hover:bg-white/10 text-gray-400 transition-colors"
                  aria-label="Close modal"
                >
                  ×
                </button>
              </div>
            )}
            <div className="p-5">{props.children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
