"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import type {
  MemberStep,
  StoredRun,
  DraftRun,
  CallUsage,
  RunControl,
  DesignRequest,
  DesignVersion,
  FinalStudioResult,
  GameDesign,
  StudioAgentMessage,
  StudioEvent,
  ValidationReport,
} from "@/lib/studio/types";

export type RunPhase = "idle" | "running" | "completed" | "paused" | "error" | "cancelled";

export type ActiveAgent = MemberStep & { modelLabel?: string };

export type StudioRunState = {
  draft: DraftRun | null;
  plan: MemberStep[];
  usage: CallUsage[];
  phase: RunPhase;
  runId: string | null;
  messages: StudioAgentMessage[];
  activeAgent: ActiveAgent | null;
  currentDesign: GameDesign | null;
  currentVersion: DesignVersion | null;
  designSummary: string | null;
  validation: ValidationReport | null;
  result: FinalStudioResult | null;
  error: string | null;
  saveWarning?: string;
};

const initialState: StudioRunState = {
  phase: "idle",
  draft: null,
  plan: [],
  usage: [],
  runId: null,
  messages: [],
  activeAgent: null,
  currentDesign: null,
  currentVersion: null,
  designSummary: null,
  validation: null,
  result: null,
  error: null,
};

type Action =
  | { type: "START"; resume?: boolean }
  | { type: "RESET" }
  | { type: "CANCELLED" }
  | { type: "LOCAL_ERROR"; error: string }
  | { type: "LOAD_RESULT"; result: StoredRun }
  | { type: "SSE"; event: StudioEvent };

function reducer(state: StudioRunState, action: Action): StudioRunState {
  switch (action.type) {
    case "RESET":
      return initialState;
    case "START":
      return { ...(action.resume ? state : initialState), phase: "running", error: null };
    case "CANCELLED":
      return { ...state, phase: "cancelled", activeAgent: null };
    case "LOCAL_ERROR":
      return { ...state, phase: "error", activeAgent: null, error: action.error };
    case "LOAD_RESULT":
      return fromStored(action.result);
    case "SSE":
      return applyEvent(state, action.event);
    default:
      return state;
  }
}

function fromStored(r: StoredRun): StudioRunState {
  const common = {
    ...initialState,
    runId: r.runId,
    messages: r.agentMessages,
    usage: r.usage ?? [],
    plan: r.plan ?? [],
    currentDesign: r.designV2 ?? r.designV1 ?? null,
    validation: r.validation ?? null,
  };
  if ("updatedAt" in r)
    return {
      ...common,
      phase: r.status === "failed" ? "error" : r.status,
      draft: r,
      error: r.error ?? null,
      currentVersion: r.designV2 ? "v2" : r.designV1 ? "v1" : null,
    };
  return { ...common, phase: "completed", currentVersion: "final", result: r };
}

function applyEvent(state: StudioRunState, event: StudioEvent): StudioRunState {
  switch (event.type) {
    case "run_started":
      return {
        ...initialState,
        runId: event.runId,
        phase: "running",
        plan: event.plan ?? [],
        usage: event.usage ?? [],
      };
    case "usage":
      return { ...state, usage: [...state.usage, event.call] };
    case "run_stopped":
      return fromStored(event.draft);
    case "agent_started":
      return {
        ...state,
        activeAgent: event,
      };
    case "agent_message": {
      const message: StudioAgentMessage = event;
      const clearActive =
        state.activeAgent?.agentId === event.agentId && state.activeAgent?.phase === event.phase;
      return {
        ...state,
        messages: [...state.messages, message],
        activeAgent: clearActive ? null : state.activeAgent,
      };
    }
    case "artifact_updated":
      return {
        ...state,
        currentDesign: { ...(state.currentDesign ?? {}), ...event.artifact } as GameDesign,
        currentVersion: event.version,
        designSummary: event.summary,
      };
    case "validation_completed":
      return { ...state, validation: event.report };
    case "run_completed":
      return { ...fromStored(event.result), saveWarning: event.saveWarning };
    case "run_failed":
      return { ...state, phase: "error", activeAgent: null, error: event.error };
    default:
      return state;
  }
}

export type UseStudioRunOptions = {
  onComplete?: () => void;
};

export function useStudioRun(options: UseStudioRunOptions = {}) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const abortRef = useRef<AbortController | null>(null);
  const onCompleteRef = useRef(options.onComplete);
  onCompleteRef.current = options.onComplete;

  const start = useCallback(async (request: DesignRequest, control: RunControl = {}) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    dispatch({ type: "START", resume: !!control.sourceId });

    try {
      const res = await fetch("/api/design", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...request, control }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        if (controller.signal.aborted) return;
        dispatch({
          type: "LOCAL_ERROR",
          error: data?.error || `请求失败（HTTP ${res.status}）。`,
        });
        return;
      }
      if (!res.body) {
        dispatch({ type: "LOCAL_ERROR", error: "服务器没有返回数据流。" });
        return;
      }

      let terminal = false;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      // Parse the SSE stream frame-by-frame (frames separated by a blank line).
      // EventSource can't POST, so we read the body stream manually.
      for (;;) {
        const { done, value } = await reader.read();
        if (controller.signal.aborted) return;
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let sep: number;
        while ((sep = buffer.indexOf("\n\n")) !== -1) {
          const frame = buffer.slice(0, sep);
          buffer = buffer.slice(sep + 2);
          const event = parseFrame(frame);
          if (event) {
            dispatch({ type: "SSE", event });
            if (event.type === "run_failed") terminal = true;
            if (event.type === "run_completed" || event.type === "run_stopped") {
              terminal = true;
              onCompleteRef.current?.();
            }
          }
        }
      }
      if (!terminal) dispatch({ type: "LOCAL_ERROR", error: "连接提前结束，请检查最近的设计项目。" });
    } catch (err) {
      if (abortRef.current !== controller) return;
      if (controller.signal.aborted) {
        dispatch({ type: "CANCELLED" });
      } else {
        dispatch({
          type: "LOCAL_ERROR",
          error: "连接中断，请确认设计工作室仍在运行。",
        });
        console.error("[useStudioRun] stream error:", err);
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }, []);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    dispatch({ type: "CANCELLED" });
  }, []);

  // The stream is closed before the server can return a cancelled draft.
  // Only recover that snapshot while the user is still viewing this run.
  useEffect(() => {
    if (state.phase !== "cancelled" || !state.runId || state.draft || state.result) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout>;
    async function recover(attempt: number) {
      try {
        const res = await fetch(`/api/runs/${state.runId}`, { signal, cache: "no-store" });
        const saved: StoredRun | null = res.ok ? await res.json() : null;
        if (!signal.aborted && saved && (saved.status === "cancelled" || "completedAt" in saved)) {
          dispatch({ type: "LOAD_RESULT", result: saved });
          onCompleteRef.current?.();
          return;
        }
      } catch {
        if (signal.aborted) return;
      }
      if (signal.aborted) return;
      if (attempt < 3) timer = setTimeout(() => recover(attempt + 1), 500);
      else onCompleteRef.current?.();
    }
    timer = setTimeout(() => recover(0), 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [state.phase, state.runId, state.draft, state.result]);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    dispatch({ type: "RESET" });
  }, []);

  const loadResult = useCallback((result: StoredRun) => {
    abortRef.current?.abort();
    abortRef.current = null;
    dispatch({ type: "LOAD_RESULT", result });
  }, []);

  return { state, start, cancel, reset, loadResult };
}

/** Extract the JSON payload from one SSE frame's `data:` line(s). */
function parseFrame(frame: string): StudioEvent | null {
  const dataLines = frame
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart());
  if (dataLines.length === 0) return null;
  try {
    return JSON.parse(dataLines.join("\n")) as StudioEvent;
  } catch {
    return null;
  }
}
