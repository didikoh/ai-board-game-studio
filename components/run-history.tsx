"use client";

import { useEffect, useRef, useState } from "react";
import type { StoredRun, RunSummary } from "@/lib/studio/types";
import { COMPLEXITY_LABELS, STATUS_LABELS } from "@/lib/studio/agent-visuals";

type Props = {
  refreshKey: number;
  disabled?: boolean;
  activeRunId: string | null;
  onOpen: (result: StoredRun) => void;
};

export function RunHistory({ disabled, refreshKey, activeRunId, onOpen }: Props) {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const opening = useRef<AbortController | null>(null);
  useEffect(() => {
    if (disabled) opening.current?.abort();
    return () => opening.current?.abort();
  }, [disabled]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/runs?limit=30", { cache: "no-store" });
        const data = (await res.json()) as { runs: RunSummary[] };
        if (!cancelled) setRuns(data.runs ?? []);
      } catch {
        /* history is best-effort */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  async function open(id: string) {
    const controller = new AbortController();
    opening.current = controller;
    setLoadingId(id);
    try {
      const res = await fetch(`/api/runs/${id}`, { cache: "no-store", signal: controller.signal });
      if (res.ok) {
        const result = (await res.json()) as StoredRun;
        if (!controller.signal.aborted) onOpen(result);
      }
    } catch {
      /* ignore */
    } finally {
      opening.current = null;
      setLoadingId(null);
    }
  }

  if (runs.length === 0) return null;

  return (
    <div className="mt-6">
      <h3 className="mb-2 text-xs font-semibold tracking-wide text-stone-400">最近的设计项目</h3>
      <ul className="max-h-80 space-y-1.5 overflow-y-auto">
        {runs.map((run) => (
          <li key={run.runId}>
            <button
              disabled={disabled || !!loadingId}
              onClick={() => open(run.runId)}
              className={`w-full rounded-xl border px-3 py-2 text-left transition hover:border-amber-300 hover:bg-amber-50/50 ${
                run.runId === activeRunId ? "border-amber-300 bg-amber-50/60" : "border-stone-200 bg-white"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium text-stone-800">{run.title}</span>
                <span className="shrink-0 text-[11px] text-stone-400">
                  {loadingId === run.runId
                    ? "打开中…"
                    : run.status.startsWith("completed")
                      ? `${run.score} 分`
                      : "恢复"}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-stone-500">
                <StatusPill status={run.status} />
                <span>
                  {run.estimatedMinutes ? (
                    <>
                      {run.minPlayers === run.maxPlayers
                        ? run.minPlayers
                        : `${run.minPlayers}–${run.maxPlayers}`}{" "}
                      人 · {run.estimatedMinutes} 分钟 · {COMPLEXITY_LABELS[run.complexity] ?? run.complexity}
                    </>
                  ) : (
                    "设计中"
                  )}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                {run.parentRunId && <span className="font-medium text-amber-800">重跑版本</span>}
                <time dateTime={run.createdAt}>
                  {new Date(run.createdAt).toLocaleString("zh-CN", {
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                    hour12: false,
                  })}
                </time>
                {run.requestCount != null && <span>· {run.requestCount} 次请求</span>}
              </div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StatusPill({ status }: { status: RunSummary["status"] }) {
  const cls =
    status === "completed"
      ? "bg-emerald-100 text-emerald-700"
      : status === "completed_with_warnings" || status === "paused"
        ? "bg-amber-100 text-amber-700"
        : "bg-red-100 text-red-700";
  return (
    <span className={`rounded px-1.5 py-0.5 font-medium ${cls}`}>{STATUS_LABELS[status] ?? status}</span>
  );
}
