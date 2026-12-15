"use client";

import { useEffect, useRef } from "react";
import type { ActiveAgent, RunPhase } from "@/hooks/use-studio-run";
import type { StudioAgentMessage } from "@/lib/studio/types";
import { memberVisual, PHASE_LABELS } from "@/lib/studio/agent-visuals";
import { AgentMessageCard } from "./agent-message-card";

type Props = {
  messages: StudioAgentMessage[];
  activeAgent: ActiveAgent | null;
  phase: RunPhase;
  onRerun?: (index: number, feedback: string) => void;
};

export function AgentDiscussion({ messages, activeAgent, phase, onRerun }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinnedToBottom = useRef(true);

  // Track whether the user has scrolled away from the bottom.
  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    pinnedToBottom.current = distance < 80;
  };

  // Auto-scroll to newest — but never yank the view if the user scrolled up.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !pinnedToBottom.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, activeAgent]);

  const empty = messages.length === 0 && !activeAgent;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b border-stone-200/70 px-5 py-3">
        <h2 className="text-sm font-semibold tracking-wide text-stone-500">团队讨论室</h2>
        <span className="text-xs text-stone-400">{messages.length} 条公开发言</span>
      </div>

      <div ref={scrollRef} onScroll={onScroll} className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
        {empty && <EmptyState phase={phase} />}

        {messages.map((entry, i) => (
          <AgentMessageCard
            key={`${entry.agentId}-${entry.timestamp}-${i}`}
            entry={entry}
            onRerun={onRerun ? (text) => onRerun(i, text) : undefined}
          />
        ))}

        {activeAgent && <TypingIndicator active={activeAgent} />}
      </div>
    </div>
  );
}

function TypingIndicator({ active }: { active: ActiveAgent }) {
  const visual = memberVisual(active.agentId);
  return (
    <div
      className={`flex items-center gap-3 rounded-2xl border border-dashed bg-white/60 p-4 ${visual.border}`}
    >
      <span
        className={`flex h-10 w-10 shrink-0 animate-pulse items-center justify-center rounded-xl text-xl ${visual.avatarBg}`}
        aria-hidden
      >
        {active.emoji ?? visual.emoji}
      </span>
      <div className="min-w-0">
        <div className="text-sm font-medium text-stone-700">
          {active.agentName}
          <span className="ml-2 text-xs font-normal text-stone-400">{PHASE_LABELS[active.phase]}</span>
        </div>
        {active.modelLabel && (
          <p className="truncate text-xs text-stone-500" title={active.modelLabel}>
            {active.modelLabel}
          </p>
        )}
        <div className="mt-1 flex items-center gap-1.5 text-sm text-stone-500">
          正在思考并撰写发言
          <span className="flex gap-1">
            <Dot delay="0ms" />
            <Dot delay="150ms" />
            <Dot delay="300ms" />
          </span>
        </div>
      </div>
    </div>
  );
}

function Dot({ delay }: { delay: string }) {
  return (
    <span
      className="inline-block h-1.5 w-1.5 animate-bounce rounded-full bg-stone-400"
      style={{ animationDelay: delay }}
    />
  );
}

function EmptyState({ phase }: { phase: RunPhase }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 py-16 text-center">
      <div className="text-5xl" aria-hidden>
        🎯
      </div>
      <p className="max-w-xs text-sm text-stone-400">
        {phase === "running"
          ? "设计团队正在集合，请稍候……"
          : "填写左侧的桌游需求，点击「召集设计团队」，即可看到团队成员依次讨论。"}
      </p>
    </div>
  );
}
