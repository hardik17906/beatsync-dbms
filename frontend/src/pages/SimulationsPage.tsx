import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, CheckCircle2, Clock, CornerDownLeft, CornerUpRight, RefreshCw, XCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { api } from "../api";
import type { PageKey } from "../components/Layout/Sidebar";
import { useAppContext } from "../context/AppContext";

type SqlToken = { type: "kw" | "str" | "num" | "comment" | "id" | "plain"; text: string };

const sqlKeywords = [
  "SELECT",
  "INSERT",
  "UPDATE",
  "DELETE",
  "FROM",
  "WHERE",
  "SET",
  "INTO",
  "VALUES",
  "JOIN",
  "COMMIT",
  "ROLLBACK",
  "START",
  "TRANSACTION",
  "FOR",
  "UPDATE",
  "FOR",
  "LOCKED",
  "LOCK",
  "CASE",
  "SIGNAL",
  "SQLSTATE",
  "TRUE",
  "FALSE",
  "ORDER",
  "BY",
];

const keywordRe = new RegExp(`\\b(${sqlKeywords.join("|")})\\b`, "gi");
const numberRe = /\b\d+\b/g;
const stringRe = /'(?:[^'\\]|\\.)*'/g;
const commentRe = /--.*$/gm;

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function tokenizeSql(step: string): SqlToken[] {
  // Simple tokenizer: comments -> strings -> numbers/keywords/identifiers.
  // This is intentionally lightweight (regex only), as requested.
  const tokens: SqlToken[] = [];
  const re = new RegExp(
    `(--.*?$)|('(?:[^'\\\\]|\\\\.)*')|(\\b\\d+\\b)|(${keywordRe.source})|(\\b[A-Za-z_][A-Za-z0-9_]*\\b)`,
    "gmi",
  );

  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(step)) !== null) {
    const start = m.index;
    if (start > lastIndex) {
      tokens.push({ type: "plain", text: step.slice(lastIndex, start) });
    }
    const [all, comment, str, num, kw, ident] = m as unknown as [
      string,
      string | undefined,
      string | undefined,
      string | undefined,
      string | undefined,
      string | undefined,
    ];
    if (comment) tokens.push({ type: "comment", text: comment });
    else if (str) tokens.push({ type: "str", text: str });
    else if (num) tokens.push({ type: "num", text: num });
    else if (kw) tokens.push({ type: "kw", text: kw.toUpperCase() });
    else if (ident) tokens.push({ type: "id", text: ident });
    else tokens.push({ type: "plain", text: all });
    lastIndex = start + all.length;
  }
  if (lastIndex < step.length) tokens.push({ type: "plain", text: step.slice(lastIndex) });
  return tokens.length ? tokens : [{ type: "plain", text: step }];
}

function SqlHighlighted(props: { step: string }) {
  const tokens = tokenizeSql(props.step);
  return (
    <code className="text-[12px] leading-6 font-mono">
      {tokens.map((t, idx) => {
        if (t.type === "kw")
          return (
            <span key={idx} className="text-sky-300 font-bold">
              {t.text}
            </span>
          );
        if (t.type === "str")
          return (
            <span key={idx} className="text-orange-300">
              {t.text}
            </span>
          );
        if (t.type === "num")
          return (
            <span key={idx} className="text-cyan-300">
              {t.text}
            </span>
          );
        if (t.type === "comment")
          return (
            <span key={idx} className="text-emerald-300 italic">
              {t.text}
            </span>
          );
        if (t.type === "id")
          return (
            <span key={idx} className="text-white/90">
              {t.text}
            </span>
          );
        return <span key={idx}>{t.text}</span>;
      })}
    </code>
  );
}

function RunButton(props: { label: string; onClick: () => void; disabled?: boolean; isLoading?: boolean; tone?: "blue" | "purple" | "red" | "amber" }) {
  const tone = props.tone ?? "purple";
  const classes =
    tone === "blue"
      ? "bg-sky-500/15 border-sky-500/30 text-sky-300"
      : tone === "red"
        ? "bg-red-500/15 border-red-500/30 text-red-300"
        : tone === "amber"
          ? "bg-amber-500/15 border-amber-500/30 text-amber-300"
          : "bg-purple-500/15 border-purple-500/30 text-purple-300";

  return (
    <button
      onClick={props.onClick}
      disabled={props.disabled || props.isLoading}
      className={`w-full py-3 rounded-2xl font-extrabold border transition-all active:scale-95 disabled:opacity-60 ${classes}`}
    >
      {props.isLoading ? (
        <span className="inline-flex items-center gap-2 justify-center">
          <span className="h-4 w-4 rounded-full border-2 border-white/20 border-t-white/80 animate-spin" />
          Running…
        </span>
      ) : (
        props.label
      )}
    </button>
  );
}

// Reusable select component styled to match the dark theme
function Select(props: { label: string; value: number | ""; onChange: (v: number) => void; options: { id: number; label: string }[]; placeholder?: string }) {
  return (
    <div>
      <label className="text-[11px] text-gray-400 uppercase font-bold tracking-widest">{props.label}</label>
      <select
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="mt-2 w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white appearance-none cursor-pointer focus:outline-none focus:border-purple-500/50"
      >
        {props.placeholder && <option value="" disabled>{props.placeholder}</option>}
        {props.options.map((o) => (
          <option key={o.id} value={o.id} className="bg-[#1a1a2e] text-white">{o.label}</option>
        ))}
      </select>
    </div>
  );
}

export function SimulationsPage(props: { onNavigate: (key: PageKey) => void }) {
  const ctx = useAppContext();
  const users = ctx.users;
  const rooms = ctx.rooms;

  // Queue items fetched once on mount
  const [queueItems, setQueueItems] = useState<{ id: number; label: string }[]>([]);
  useEffect(() => {
    // Fetch queue from all rooms and flatten
    Promise.all(rooms.map((r: any) => api.rooms.queue(r.RoomID).catch(() => [])))
      .then((all) => {
        const flat = (all as any[][]).flat();
        const seen = new Set<number>();
        const items: { id: number; label: string }[] = [];
        for (const q of flat) {
          if (!seen.has(q.QueueID)) {
            seen.add(q.QueueID);
            items.push({ id: q.QueueID, label: `#${q.QueueID} — ${q.Title ?? "Unknown"} by ${q.Artist ?? "?"}` });
          }
        }
        setQueueItems(items);
      });
  }, [rooms]);

  const userOptions = users.map((u: any) => ({ id: u.UserID, label: `${u.Name} (ID ${u.UserID})` }));
  const roomOptions = rooms.map((r: any) => ({ id: r.RoomID, label: `${r.RoomName} (ID ${r.RoomID})` }));

  // Simulation 1
  const [s1UserId, setS1UserId] = useState<number | "">("" );
  const [s1QueueId, setS1QueueId] = useState<number | "">("" );
  const [s1Loading, setS1Loading] = useState(false);
  const [s1Result, setS1Result] = useState<any | null>(null);

  // Simulation 2 (lost update)
  const [s2QueueId, setS2QueueId] = useState<number | "">("" );
  const [s2Loading, setS2Loading] = useState(false);
  const [s2Result, setS2Result] = useState<any | null>(null);

  // Simulation 3 (locked)
  const [s3QueueId, setS3QueueId] = useState<number | "">("" );
  const [s3Loading, setS3Loading] = useState(false);
  const [s3Result, setS3Result] = useState<any | null>(null);

  // Simulation 4 (race room join)
  const [s4RoomId, setS4RoomId] = useState<number | "">("" );
  const [s4UserA, setS4UserA] = useState<number | "">("" );
  const [s4UserB, setS4UserB] = useState<number | "">("" );
  const [s4Loading, setS4Loading] = useState(false);
  const [s4Result, setS4Result] = useState<any | null>(null);

  // Reset panel
  const [resetQueueId, setResetQueueId] = useState<number | "">("" );
  const [resetLoading, setResetLoading] = useState(false);
  const [resetResult, setResetResult] = useState<any | null>(null);

  // Live room snapshot (refreshed on demand)
  const [roomSnapshot, setRoomSnapshot] = useState<{ status: string; active: number; capacity: number } | null>(null);
  const [roomSnapshotLoading, setRoomSnapshotLoading] = useState(false);

  const refreshRoomSnapshot = async (roomId: number) => {
    setRoomSnapshotLoading(true);
    try {
      const room = await api.rooms.get(roomId);
      setRoomSnapshot({
        status: room.Status,
        active: room.ActiveParticipants,
        capacity: room.Capacity,
      });
    } catch {
      ctx.pushToast("Failed to fetch room state", "error");
    } finally {
      setRoomSnapshotLoading(false);
    }
  };

  const runS1 = async () => {
    if (s1UserId === "" || s1QueueId === "") return ctx.pushToast("Select a user and queue item", "error");
    setS1Loading(true);
    setS1Result(null);
    try {
      const res = await api.simulations.normalVote({ user_id: s1UserId, queue_id: s1QueueId });
      setS1Result(res);
    } catch (e) {
      ctx.pushToast((e as Error).message || "Simulation failed", "error");
    } finally {
      setS1Loading(false);
    }
  };

  const runS2 = async () => {
    if (s2QueueId === "") return ctx.pushToast("Select a queue item", "error");
    setS2Loading(true);
    setS2Result(null);
    try {
      const res = await api.simulations.concurrentVotes({ queue_id: s2QueueId });
      setS2Result(res);
    } catch (e) {
      ctx.pushToast((e as Error).message || "Simulation failed", "error");
    } finally {
      setS2Loading(false);
    }
  };

  const runS3 = async () => {
    if (s3QueueId === "") return ctx.pushToast("Select a queue item", "error");
    setS3Loading(true);
    setS3Result(null);
    try {
      const res = await api.simulations.concurrentVotesLocked({ queue_id: s3QueueId });
      setS3Result(res);
    } catch (e) {
      ctx.pushToast((e as Error).message || "Simulation failed", "error");
    } finally {
      setS3Loading(false);
    }
  };

  const runS4 = async () => {
    if (s4RoomId === "" || s4UserA === "" || s4UserB === "") return ctx.pushToast("Select a room and both users", "error");
    if (s4UserA === s4UserB) return ctx.pushToast("User A and User B must be different", "error");
    setS4Loading(true);
    setS4Result(null);
    try {
      const res = await api.simulations.concurrentRoomJoin({ room_id: s4RoomId, user_a: s4UserA, user_b: s4UserB });
      setS4Result(res);
    } catch (e) {
      ctx.pushToast((e as Error).message || "Simulation failed", "error");
    } finally {
      setS4Loading(false);
    }
  };

  const runReset = async () => {
    if (resetQueueId === "") return ctx.pushToast("Select a queue item to reset", "error");
    setResetLoading(true);
    setResetResult(null);
    try {
      const res = await api.simulations.reset({
        queue_id: resetQueueId,
        room_id: s4RoomId === "" ? undefined : s4RoomId,
        user_a: s4UserA === "" ? undefined : s4UserA,
        user_b: s4UserB === "" ? undefined : s4UserB,
      });
      setResetResult(res);
      if (res?.success) ctx.pushToast(
        `Reset complete — Room ${s4RoomId}: ${res.final_active_count}/${res.capacity} active, Status: ${res.final_status}`,
        "success"
      );
      else ctx.pushToast(res?.message || "Reset failed", "error");
    } catch (e) {
      ctx.pushToast((e as Error).message || "Reset failed", "error");
    } finally {
      setResetLoading(false);
    }
  };

  const compare2and3 = useMemo(() => {
    if (!s2Result || !s3Result) return null;
    return {
      expected: s2Result.expected_upvotes,
      noLockFinal: s2Result.final_upvotes,
      lockedFinal: s3Result.final_upvotes,
      s2Success: !!s2Result.success,
      s3Success: !!s3Result.success,
    };
  }, [s2Result, s3Result]);

  const renderStepList = (steps: string[], tone: "normal" | "red" | "gray" = "normal", delayBaseMs = 100) => {
    return (
      <div className="space-y-2">
        {steps.map((step, idx) => {
          const isRed = tone === "red";
          const isGray = tone === "gray";
          return (
            <motion.div
              key={`${step}-${idx}`}
              initial={{ opacity: 0, y: 6, filter: "blur(1px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ delay: (idx * delayBaseMs) / 1000 }}
              className={`p-3 rounded-xl border border-white/10 bg-white/5 ${
                isRed ? "bg-red-500/10 border-red-500/20" : isGray ? "opacity-60" : ""
              }`}
            >
              <SqlHighlighted step={step} />
            </motion.div>
          );
        })}
      </div>
    );
  };

  const splitTSteps = (steps: string[], locked: boolean) => {
    const t1Prefix = locked ? "T1" : "T1:";
    const t2Prefix = locked ? "T2" : "T2:";
    const finalPrefix = locked ? "FINAL (LOCKED):" : "FINAL:";
    const left = steps.filter((s) => locked ? s.startsWith("T1") : s.startsWith("T1:"));
    const right = steps.filter((s) => locked ? s.startsWith("T2") : s.startsWith("T2:"));
    const final = steps.filter((s) => s.startsWith(finalPrefix));
    const otherFinal = steps.filter((s) => !s.startsWith("T1") && !s.startsWith("T2") && !s.startsWith(finalPrefix));
    return { left, right, final: [...final, ...otherFinal] };
  };

  const SqlStepBlock = (props: { step: string; highlight?: boolean; title?: string; delayMs: number; muted?: boolean; key?: React.Key }) => {
    const cls = props.highlight
      ? "bg-red-500/12 border-red-500/30"
      : props.muted
        ? "bg-white/5 opacity-60"
        : "bg-white/5 border-white/10";
    return (
      <motion.div
        initial={{ opacity: 0, y: 8, filter: "blur(1px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        transition={{ delay: props.delayMs / 1000 }}
        className={`p-3 rounded-xl border ${cls}`}
        title={props.title}
      >
        <SqlHighlighted step={props.step} />
      </motion.div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto pt-20 pb-24 px-4 sm:px-6">
      <div className="mb-8">
        <h2 className="text-3xl font-extrabold tracking-tight">Database Transaction Simulations</h2>
        <p className="text-sm text-gray-400 mt-2">
          Visualize ACID behavior, concurrency pitfalls, and trigger-enforced constraints step-by-step.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Simulation 1 */}
        <div className="glass rounded-2xl p-6 border border-white/10">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <div className="text-sm font-extrabold flex items-center gap-2">
                <CornerUpRight size={18} className="text-sky-300" /> Normal Vote — Basic Transaction
              </div>
              <div className="text-sm text-gray-400 mt-2">Demonstrates standard ACID-compliant vote insertion with commit.</div>
            </div>
            {s1Result && (
              <div className={`px-3 py-1 rounded-full border text-xs font-bold ${s1Result.success ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300" : "bg-red-500/15 border-red-500/30 text-red-300"}`}>
                {s1Result.success ? "✓ Committed" : "✗ Rolled Back"}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select label="User" value={s1UserId} onChange={setS1UserId} options={userOptions} placeholder="— select user —" />
            <Select label="Queue Item" value={s1QueueId} onChange={setS1QueueId} options={queueItems} placeholder="— select queue item —" />
          </div>

          <div className="mt-4">
            <RunButton label="Run Simulation" onClick={() => void runS1()} isLoading={s1Loading} tone="blue" />
          </div>

          <AnimatePresence>
            {s1Result && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-5">
                <div className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">SQL Steps</div>
                {renderStepList(s1Result.steps || [], "normal", 100)}
                <div className="mt-3 p-4 rounded-xl border border-white/10 bg-black/10 flex items-center justify-between gap-3">
                  <div className="text-sm text-gray-400">Final state</div>
                  <div className="text-sm font-bold">
                    Upvotes after commit: <span className="text-purple-300 font-mono">{s1Result.upvotes ?? "—"}</span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Simulation 2 */}
        <div className="glass rounded-2xl p-6 border border-white/10">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <div className="text-sm font-extrabold flex items-center gap-2">
                <CornerDownLeft size={18} className="text-purple-300" /> Lost Update Problem
              </div>
              <div className="text-sm text-gray-400 mt-2">Two transactions read the same value. One overwrite causes a lost write.</div>
            </div>
            {s2Result && (
              <div className={`px-3 py-1 rounded-full border text-xs font-bold ${s2Result.success ? "bg-red-500/15 border-red-500/30 text-red-300" : "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"}`}>
                {s2Result.success ? "⚠ Lost Update" : "✓ No Lost Update"}
              </div>
            )}
          </div>

          <Select label="Queue Item" value={s2QueueId} onChange={setS2QueueId} options={queueItems} placeholder="— select queue item —" />

          <div className="mt-4">
            <RunButton label="Run Simulation" onClick={() => void runS2()} isLoading={s2Loading} tone="purple" />
          </div>

          <AnimatePresence>
            {s2Result && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-5">
                <div className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Transaction View</div>
                {(() => {
                  const { left, right, final } = splitTSteps(s2Result.steps || [], false);
                  const expected = s2Result.expected_upvotes;
                  const actual = s2Result.final_upvotes;
                  const lost = actual < expected;

                  return (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                      <div className="lg:col-span-1 space-y-2">
                        {left.map((step: string, idx: number) => {
                          const highlight = /T1:\s*UPDATE\s+Queue/i.test(step);
                          return (
                            <SqlStepBlock
                              key={`l-${idx}`}
                              step={step}
                              highlight={highlight}
                              title="Lost Update! T1's write was overwritten"
                              delayMs={idx * 150}
                            />
                          );
                        })}
                      </div>

                      <div className="lg:col-span-1 flex items-center justify-center">
                        <div className="h-full w-[2px] bg-white/10 rounded-full relative">
                          <div className="absolute top-0 left-1/2 -translate-x-1/2 text-[10px] text-gray-500 font-mono">
                            Timeline
                          </div>
                          <div className="absolute left-1/2 -translate-x-1/2 top-1/2 w-3 h-3 rounded-full bg-purple-300/80 shadow-[0_0_18px_rgba(188,19,254,0.45)]" />
                        </div>
                      </div>

                      <div className="lg:col-span-1 space-y-2">
                        {right.map((step: string, idx: number) => {
                          const highlight = /T2:\s*UPDATE\s+Queue/i.test(step);
                          return (
                            <SqlStepBlock
                              key={`r-${idx}`}
                              step={step}
                              highlight={highlight}
                              title="Lost Update! T1's write was overwritten"
                              delayMs={(left.length + idx) * 150}
                            />
                          );
                        })}
                      </div>

                      {final.length > 0 && (
                        <div className="lg:col-span-3 mt-2">
                          <div className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">FINAL</div>
                          <div className="space-y-2">
                            {final.map((step: string, idx: number) => (
                              <motion.div
                                key={`f-${idx}`}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: (left.length + right.length + idx) * 0.08 }}
                                className={`p-3 rounded-xl border border-white/10 bg-white/5`}
                              >
                                <SqlHighlighted step={step} />
                              </motion.div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="lg:col-span-3">
                        <div className="mt-4 p-4 rounded-xl border border-white/10 bg-black/10 flex flex-wrap items-center justify-between gap-3">
                          <div className="text-sm">
                            Expected: <span className="font-mono text-purple-300">{expected ?? "—"}</span>
                          </div>
                          <div className={`text-sm font-bold ${lost ? "text-red-300" : "text-emerald-300"}`}>
                            Actual: <span className="font-mono">{actual ?? "—"}</span>
                          </div>
                          <div className={`text-sm ${lost ? "text-red-300" : "text-emerald-300"}`}>
                            {lost ? "Lost Update detected." : "Writes merged correctly."}
                          </div>
                        </div>
                        <div className="text-sm text-gray-400 mt-2">
                          Both transactions read the same value, each wrote X+1, but we expected X+2. One vote was lost!
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Simulation 3 */}
        <div className="glass rounded-2xl p-6 border border-white/10">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <div className="text-sm font-extrabold flex items-center gap-2">
                <ArrowLeftRight size={18} className="text-purple-300" /> Pessimistic Locking — SELECT FOR UPDATE
              </div>
              <div className="text-sm text-gray-400 mt-2">Row-level locking prevents lost updates. T2 waits for T1.</div>
            </div>
            {s3Result && (
              <div className={`px-3 py-1 rounded-full border text-xs font-bold ${s3Result.success ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300" : "bg-red-500/15 border-red-500/30 text-red-300"}`}>
                {s3Result.success ? "✓ No Lost Update" : "✗ Issue with locking"}
              </div>
            )}
          </div>

          <Select label="Queue Item" value={s3QueueId} onChange={setS3QueueId} options={queueItems} placeholder="— select queue item —" />

          <div className="mt-4">
            <RunButton label="Run Simulation" onClick={() => void runS3()} isLoading={s3Loading} tone="purple" />
          </div>

          <AnimatePresence>
            {s3Result && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-5">
                {(() => {
                  const { left, right, final } = splitTSteps(s3Result.steps || [], true);
                  const expected = s3Result.expected_upvotes;
                  const actual = s3Result.final_upvotes;
                  const ok = actual === expected;

                  return (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        <div className="lg:col-span-1 space-y-2">
                          {left.map((step: string, idx: number) => (
                            <SqlStepBlock key={`l-${idx}`} step={step} delayMs={idx * 150} />
                          ))}
                        </div>

                        <div className="lg:col-span-1 flex flex-col items-center">
                          <div className="text-xs text-gray-500 font-mono mb-2">Lock Timeline</div>
                          <div className="flex items-center justify-center w-full">
                            <div className="h-[140px] w-[2px] bg-white/10 rounded-full" />
                          </div>
                          <div className="mt-3 text-sm px-3 py-2 rounded-xl border border-white/10 bg-white/5">
                            ⏳ Waiting for lock…
                          </div>
                        </div>

                        <div className="lg:col-span-1 space-y-2">
                          {right.map((step: string, idx: number) => (
                            <SqlStepBlock
                              key={`r-${idx}`}
                              step={step}
                              muted
                              delayMs={(left.length + idx + 1) * 150}
                              title="T2 wakes up only after T1 commits."
                            />
                          ))}
                        </div>

                        {final.length > 0 && (
                          <div className="lg:col-span-3">
                            <div className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">FINAL</div>
                            <div className="space-y-2">
                              {final.map((step: string, idx: number) => (
                                <motion.div
                                  key={`f-${idx}`}
                                  initial={{ opacity: 0, y: 6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  transition={{ delay: (left.length + right.length + idx) * 0.08 }}
                                  className={`p-3 rounded-xl border border-white/10 bg-white/5`}
                                >
                                  <SqlHighlighted step={step} />
                                </motion.div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="mt-2 p-4 rounded-xl border border-white/10 bg-black/10 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-sm">
                          Expected: <span className="font-mono text-purple-300">{expected ?? "—"}</span>
                        </div>
                        <div className={`text-sm font-bold ${ok ? "text-emerald-300" : "text-red-300"}`}>
                          Actual: <span className="font-mono">{actual ?? "—"}</span>
                        </div>
                        <div className={`text-sm ${ok ? "text-emerald-300" : "text-red-300"}`}>{ok ? "T2 ran with updated value." : "Unexpected final state."}</div>
                      </div>
                    </div>
                  );
                })()}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Simulation 4 */}
        <div className="glass rounded-2xl p-6 border border-white/10">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <div className="text-sm font-extrabold flex items-center gap-2">
                <Clock size={18} className="text-red-300" /> Race Condition — Room Capacity
              </div>
              <div className="text-sm text-gray-400 mt-2">
                Two users try to join the same room simultaneously. The DB trigger enforces the capacity constraint.
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select label="Room" value={s4RoomId} onChange={setS4RoomId} options={roomOptions} placeholder="— select room —" />
            <Select label="User A" value={s4UserA} onChange={setS4UserA} options={userOptions} placeholder="— select user —" />
            <Select label="User B" value={s4UserB} onChange={setS4UserB} options={userOptions} placeholder="— select user —" />
          </div>

          <div className="mt-4">
            <RunButton label="Run Simulation" onClick={() => void runS4()} isLoading={s4Loading} tone="red" />
          </div>

          <AnimatePresence>
            {s4Result && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-5">
                <div className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Concurrent Requests</div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-1 space-y-2">
                    {(s4Result.steps || []).filter((s: string) => s.startsWith("Request A:")).map((step: string, idx: number) => (
                      <SqlStepBlock key={`a-${idx}`} step={step} delayMs={idx * 150} />
                    ))}
                  </div>
                  <div className="lg:col-span-1 flex items-center justify-center">
                    <div className="h-full w-[2px] bg-white/10 rounded-full relative" />
                  </div>
                  <div className="lg:col-span-1 space-y-2">
                    {(s4Result.steps || []).filter((s: string) => s.startsWith("Request B:")).map((step: string, idx: number) => (
                      <SqlStepBlock key={`b-${idx}`} step={step} delayMs={idx * 150 + 120} />
                    ))}
                  </div>
                  <div className="lg:col-span-3">
                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className={`p-4 rounded-xl border ${s4Result.result_a?.success ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-red-500/30 bg-red-500/10 text-red-300"}`}>
                        <div className="text-xs text-gray-400 uppercase font-bold tracking-widest">User A</div>
                        <div className="mt-2 flex items-center gap-2 font-extrabold">
                          {s4Result.result_a?.success ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                          {s4Result.result_a?.success ? "✓ Joined" : "✗ Blocked (Room Full)"}
                        </div>
                        <div className="text-sm text-gray-300 mt-1 font-mono">UserID: {s4Result.result_a?.user_id}</div>
                      </div>
                      <div className={`p-4 rounded-xl border ${s4Result.result_b?.success ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-red-500/30 bg-red-500/10 text-red-300"}`}>
                        <div className="text-xs text-gray-400 uppercase font-bold tracking-widest">User B</div>
                        <div className="mt-2 flex items-center gap-2 font-extrabold">
                          {s4Result.result_b?.success ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                          {s4Result.result_b?.success ? "✓ Joined" : "✗ Blocked (Room Full)"}
                        </div>
                        <div className="text-sm text-gray-300 mt-1 font-mono">UserID: {s4Result.result_b?.user_id}</div>
                      </div>
                    </div>
                    <div className="text-sm text-gray-400 mt-3">
                      The `trg_capacity_constraint` trigger fired a SIGNAL SQLSTATE '45000' to reject the second insert.
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Reset Panel */}
      <div className="mt-6 glass rounded-2xl p-6 border border-white/10">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-sm font-extrabold flex items-center gap-2">
              <Clock size={18} className="text-amber-300" /> Reset Simulation State
            </div>
            <div className="text-sm text-gray-400 mt-2">Removes simulation users from the room and resets Room.Status from live participant count.</div>
          </div>
          {resetResult && (
            <div className={`px-3 py-1 rounded-full border text-xs font-bold ${resetResult.success ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300" : "bg-red-500/15 border-red-500/30 text-red-300"}`}>
              {resetResult.success ? "✓ Reset complete" : "✗ Reset failed"}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end mt-4">
          <Select label="Queue Item" value={resetQueueId} onChange={setResetQueueId} options={queueItems} placeholder="— select queue item —" />
          <div>
            <RunButton label="Reset State" onClick={() => void runReset()} isLoading={resetLoading} tone="amber" />
          </div>
          <div>
            <button
              onClick={() => void refreshRoomSnapshot(s4RoomId)}
              disabled={roomSnapshotLoading}
              className="w-full py-3 rounded-2xl font-extrabold border border-white/20 bg-white/5 hover:bg-white/10 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <RefreshCw size={15} className={roomSnapshotLoading ? "animate-spin" : ""} />
              Refresh Room {s4RoomId}
            </button>
          </div>
        </div>

        {/* Live room state after reset */}
        {roomSnapshot && (
          <div className="mt-4 p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5">
            <div className="text-xs font-bold text-emerald-300 uppercase tracking-widest mb-3">Live Room {s4RoomId} State</div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div>
                <div className="text-[11px] text-gray-500 uppercase tracking-widest">Active Users</div>
                <div className="text-2xl font-extrabold font-mono text-purple-300 mt-1">{roomSnapshot.active}</div>
              </div>
              <div>
                <div className="text-[11px] text-gray-500 uppercase tracking-widest">Capacity</div>
                <div className="text-2xl font-extrabold font-mono text-gray-300 mt-1">{roomSnapshot.capacity}</div>
              </div>
              <div>
                <div className="text-[11px] text-gray-500 uppercase tracking-widest">Status</div>
                <div className={`text-2xl font-extrabold mt-1 ${
                  roomSnapshot.status === "Full" ? "text-red-300"
                  : roomSnapshot.status === "Active" ? "text-emerald-300"
                  : "text-amber-300"
                }`}>{roomSnapshot.status}</div>
              </div>
            </div>
          </div>
        )}

        <AnimatePresence>
          {resetResult && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4">
              <div className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Reset Steps</div>
              {renderStepList(resetResult.steps || ["(no steps returned)"], "normal", 120)}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Comparison table */}
      {compare2and3 && (
        <div className="mt-6 glass rounded-2xl p-6 border border-white/10">
          <div className="text-sm font-extrabold">Lost Update vs Locked — Side by Side</div>
          <div className="text-sm text-gray-400 mt-2">
            {`Expected: ${compare2and3.expected} vote count`}
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm border border-white/10 rounded-xl overflow-hidden">
              <thead className="bg-black/30 text-gray-400 text-[11px] uppercase tracking-widest">
                <tr>
                  <th className="px-4 py-3 font-bold">Scenario</th>
                  <th className="px-4 py-3 font-bold">Final value</th>
                  <th className="px-4 py-3 font-bold">Result</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-white/10">
                  <td className="px-4 py-3 font-bold">No Locking (no FOR UPDATE)</td>
                  <td className="px-4 py-3 font-mono text-purple-300">{compare2and3.noLockFinal ?? "—"}</td>
                  <td className={`px-4 py-3 font-bold ${compare2and3.noLockFinal < compare2and3.expected ? "text-red-300" : "text-emerald-300"}`}>
                    {compare2and3.noLockFinal < compare2and3.expected ? "Lost write" : "OK"}
                  </td>
                </tr>
                <tr className="border-t border-white/10">
                  <td className="px-4 py-3 font-bold">Locked (FOR UPDATE)</td>
                  <td className="px-4 py-3 font-mono text-purple-300">{compare2and3.lockedFinal ?? "—"}</td>
                  <td className={`px-4 py-3 font-bold ${compare2and3.lockedFinal === compare2and3.expected ? "text-emerald-300" : "text-red-300"}`}>
                    {compare2and3.lockedFinal === compare2and3.expected ? "✓ Correct" : "Mismatch"}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

