import React from "react";
import { CheckCircle2, ShieldAlert, Zap } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { ToastPayload } from "../../context/AppContext";

export function ToastStack(props: { toasts: ToastPayload[]; onDismiss: (id: string) => void }) {
  return (
    <div className="fixed bottom-6 right-6 z-[120] flex flex-col gap-3 items-end pointer-events-none">
      <AnimatePresence>
        {props.toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, x: 80, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 90, scale: 0.92 }}
            transition={{ type: "spring", stiffness: 260, damping: 22 }}
            className={`pointer-events-auto px-5 py-4 rounded-2xl glass border shadow-2xl flex items-center gap-3 ${
              toast.type === "success"
                ? "border-emerald-500/40 text-emerald-300"
                : toast.type === "error"
                  ? "border-red-500/40 text-red-300"
                  : "border-purple-500/40 text-purple-300"
            }`}
            onClick={() => props.onDismiss(toast.id)}
          >
            {toast.type === "info" && <Zap size={18} />}
            {toast.type === "success" && <CheckCircle2 size={18} />}
            {toast.type === "error" && <ShieldAlert size={18} />}
            <span className="font-bold text-sm">{toast.message}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

