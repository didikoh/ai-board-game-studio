"use client";

import { useState } from "react";
import { useStudioRun } from "@/hooks/use-studio-run";
import type { TeamStatus } from "@/lib/providers/settings";
import type { DesignRequest, RunControl, StoredRun } from "@/lib/studio/types";
import { StudioReview } from "./studio-review";
import { AgentDiscussion } from "./agent-discussion";
import { CurrentDesignPanel } from "./current-design-panel";
import { ModelSettings } from "./model-settings";
import { ProjectBriefForm } from "./project-brief-form";
import { RunHistory } from "./run-history";

export function StudioDashboard() {
  const [health, setHealth] = useState<TeamStatus | null>(null);
  const [historyKey, setHistoryKey] = useState(0);
  // Reload the saved-runs list once a run finishes and is persisted.
  const { state, start, cancel, reset, loadResult } = useStudioRun({
    onComplete: () => setHistoryKey((k) => k + 1),
  });

  const ready = Boolean(health?.ready);
  const running = state.phase === "running";

  function handleSubmit(request: DesignRequest, review: boolean) {
    start(request, { review });
  }

  const source = state.saveWarning ? null : (state.result ?? state.draft);
  function resume(options: RunControl) {
    if (!source || running) return;
    start(source.request, { ...options, sourceId: source.runId, revision: state.draft?.updatedAt });
  }

  function handleOpenHistory(result: StoredRun) {
    loadResult(result);
  }

  return (
    <div className="flex h-screen flex-col bg-[#faf7f2]">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-stone-200/80 bg-white/70 px-3 py-3 backdrop-blur sm:px-5">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-lg shadow-sm">
            🎲
          </span>
          <div>
            <h1 className="text-sm font-bold leading-tight text-stone-800 sm:text-base">
              AI Board Game Studio
            </h1>
            <p className="text-xs text-stone-500">AI 桌游设计实验室 · v2.0</p>
          </div>
        </div>
        <ModelSettings status={health} onStatus={setHealth} running={running} />
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 xl:grid-cols-[340px_minmax(0,1fr)_440px] xl:overflow-hidden">
        {/* Left — Project Brief + history */}
        <aside className="flex flex-col rounded-2xl border border-stone-200 bg-white/60 p-4 xl:min-h-0 xl:overflow-y-auto">
          <h2 className="mb-3 text-sm font-semibold tracking-wide text-stone-500">项目需求</h2>
          <ProjectBriefForm
            running={running}
            ready={ready}
            notReadyMessage={!ready ? health?.message : undefined}
            onSubmit={handleSubmit}
            onCancel={cancel}
            onReset={reset}
          />
          <RunHistory
            disabled={running}
            refreshKey={historyKey}
            activeRunId={state.runId}
            onOpen={handleOpenHistory}
          />
        </aside>

        {/* Middle — Agent discussion */}
        <section className="flex h-[70vh] min-h-0 flex-col overflow-hidden rounded-2xl border border-stone-200 bg-stone-50/40 xl:h-full">
          {state.saveWarning && (
            <p role="alert" className="bg-amber-50 p-3 text-sm text-amber-900">
              {state.saveWarning}
            </p>
          )}
          {state.phase === "error" && state.error && (
            <div
              role="alert"
              className="max-h-32 overflow-auto break-words border-b border-red-100 bg-red-50 px-5 py-2.5 text-sm text-red-700"
            >
              ⚠️ {state.error}
            </div>
          )}
          {state.phase === "cancelled" && (
            <div className="border-b border-stone-200 bg-stone-100 px-5 py-2.5 text-sm text-stone-600">
              {state.draft || !state.runId
                ? "运行已取消。"
                : "运行已取消。进度保存后可从「最近的设计项目」继续。"}
            </div>
          )}
          <AgentDiscussion
            key={state.runId}
            onRerun={
              source && !running
                ? (restartAt, feedback) => resume({ review: true, restartAt, feedback })
                : undefined
            }
            messages={state.messages}
            activeAgent={state.activeAgent}
            phase={state.phase}
          />
          {state.draft && (
            <StudioReview
              key={state.draft.runId + state.draft.updatedAt}
              draft={state.draft}
              running={running}
              onSubmit={resume}
            />
          )}
        </section>

        {/* Right — Current design + results */}
        <section className="flex h-[70vh] min-h-0 flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white/60 xl:h-full">
          <CurrentDesignPanel state={state} onNewProject={reset} />
        </section>
      </main>
    </div>
  );
}
