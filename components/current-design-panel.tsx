"use client";

import type { StudioRunState } from "@/hooks/use-studio-run";
import { memberVisual, COMPLEXITY_LABELS, PHASE_LABELS, PHASE_ORDER } from "@/lib/studio/agent-visuals";
import type { GameDesign, MemberStep } from "@/lib/studio/types";
import { UsagePanel } from "./usage-panel";
import { ResultTabs } from "./result-tabs";

type Props = {
  state: StudioRunState;
  onNewProject: () => void;
};

export function CurrentDesignPanel({ state, onNewProject }: Props) {
  const design = state.currentDesign;
  const version = state.result ? "final" : state.currentVersion;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-stone-200/70 px-5 py-3">
        <h2 className="text-sm font-semibold tracking-wide text-stone-500">当前设计产物</h2>
        {version && (
          <span className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-xs font-medium text-stone-500">
            {version === "final" ? "最终版" : version.toUpperCase()}
          </span>
        )}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <UsagePanel calls={state.usage} />
        {state.result && !state.result.usage && (
          <p className="text-xs text-stone-500">此历史项目没有用量记录。</p>
        )}
        {design ? (
          <SummaryCard design={design} state={state} />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-stone-200 py-10 text-center text-sm text-stone-400">
            <span className="text-3xl" aria-hidden>
              📦
            </span>
            设计产物会在这里逐步生成
          </div>
        )}

        {!state.result && <ProgressStepper state={state} />}

        {state.result && <ResultTabs result={state.result} onNewProject={onNewProject} />}
      </div>
    </div>
  );
}

function SummaryCard({ design, state }: { design: GameDesign; state: StudioRunState }) {
  const { metadata, audience } = design;
  const players =
    audience.minPlayers === audience.maxPlayers
      ? `${audience.minPlayers} 人`
      : `${audience.minPlayers}-${audience.maxPlayers} 人`;
  const validation = state.validation;
  const activeName = state.activeAgent
    ? state.activeAgent.agentName
    : state.phase === "completed"
      ? "已完成"
      : state.phase === "running"
        ? "进行中"
        : "—";

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <h3 className="text-lg font-bold text-stone-900">{metadata.title || "（尚未命名）"}</h3>
      {metadata.tagline && <p className="mt-0.5 text-sm text-stone-500">{metadata.tagline}</p>}

      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <Meta label="玩家人数" value={players} />
        <Meta label="预计时长" value={`约 ${audience.estimatedMinutes} 分钟`} />
        <Meta label="复杂度" value={COMPLEXITY_LABELS[audience.complexity] ?? audience.complexity} />
        <Meta label="当前阶段" value={activeName} />
      </dl>

      {design.coreLoop.length > 0 && (
        <div className="mt-3">
          <div className="text-xs font-medium text-stone-400">核心循环</div>
          <div className="mt-1 flex flex-wrap gap-1">
            {design.coreLoop.slice(0, 6).map((step, i) => (
              <span key={i} className="rounded-lg bg-stone-100 px-2 py-0.5 text-xs text-stone-600">
                {i + 1}. {step}
              </span>
            ))}
          </div>
        </div>
      )}

      {validation && (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-stone-100 bg-stone-50 p-3">
          <ScoreBadge score={validation.score} passed={validation.passed} />
          <div className="text-xs text-stone-500">
            <div>
              自动验证：
              <span className={validation.passed ? "text-emerald-600" : "text-red-600"}>
                {validation.passed ? " 通过" : " 存在错误"}
              </span>
            </div>
            <div className="mt-0.5">
              {validation.errors.length} 个错误 · {validation.warnings.length} 个提醒
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-stone-50 px-2.5 py-1.5">
      <dt className="text-[11px] text-stone-400">{label}</dt>
      <dd className="font-medium text-stone-700">{value}</dd>
    </div>
  );
}

function ScoreBadge({ score, passed }: { score: number; passed: boolean }) {
  const color = !passed
    ? "text-red-600 border-red-200 bg-red-50"
    : score >= 85
      ? "text-emerald-600 border-emerald-200 bg-emerald-50"
      : score >= 70
        ? "text-amber-600 border-amber-200 bg-amber-50"
        : "text-orange-600 border-orange-200 bg-orange-50";
  return (
    <div
      className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-full border ${color}`}
    >
      <span className="text-lg font-bold leading-none">{score}</span>
      <span className="text-[9px] leading-none">分</span>
    </div>
  );
}

function ProgressStepper({ state }: { state: StudioRunState }) {
  const steps: MemberStep[] = state.plan.length
    ? [...state.plan]
    : PHASE_ORDER.filter((step) => step.phase !== "validation").map((s) => ({
        ...s,
        agentName: memberVisual(s.agentId).displayName,
      }));
  steps.splice(
    steps.findIndex((s) => s.phase === "final_balance"),
    0,
    { phase: "validation", agentId: "lead-designer", agentName: "程序验证" },
  );

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium text-stone-400">运行流程</div>
      <ol className="mt-2 space-y-1.5">
        {steps.map(({ phase, agentId, agentName }) => {
          const isActive = state.activeAgent?.phase === phase && state.activeAgent.agentId === agentId;
          const isDone =
            phase === "validation"
              ? !!state.validation
              : state.messages.some((m) => m.phase === phase && m.agentId === agentId);
          const visual = memberVisual(agentId);
          return (
            <li key={phase + agentId} className="flex items-center gap-2.5 text-sm">
              <StepMarker done={isDone} active={isActive} dot={visual.dot} />
              <span
                className={
                  isDone ? "text-stone-700" : isActive ? "font-medium text-stone-900" : "text-stone-400"
                }
              >
                {phase === "advisor" ? agentName + " · " : ""}
                {PHASE_LABELS[phase]}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function StepMarker({ done, active, dot }: { done: boolean; active: boolean; dot: string }) {
  if (done) {
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[11px] text-white">
        ✓
      </span>
    );
  }
  if (active) {
    return (
      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${dot}`}>
        <span className="h-2 w-2 animate-ping rounded-full bg-white/80" />
      </span>
    );
  }
  return <span className="h-5 w-5 shrink-0 rounded-full border-2 border-stone-200" />;
}
