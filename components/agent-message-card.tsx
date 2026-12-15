import { useState } from "react";
import { LuRotateCcw } from "react-icons/lu";
import type { StudioAgentMessage } from "@/lib/studio/types";
import { memberVisual, PHASE_LABELS } from "@/lib/studio/agent-visuals";

export function AgentMessageCard({
  entry,
  onRerun,
}: {
  entry: StudioAgentMessage;
  onRerun?: (feedback: string) => void;
}) {
  const [feedback, setFeedback] = useState(entry.feedback ?? "");
  const visual = memberVisual(entry.agentId);
  const time = formatTime(entry.timestamp);
  const { message } = entry;

  return (
    <article className={`rounded-2xl border bg-white p-4 shadow-sm ${visual.border}`}>
      <header className="flex items-center gap-3">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl ${visual.avatarBg}`}
          aria-hidden
        >
          {entry.emoji ?? visual.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="max-w-[65%] truncate font-semibold text-stone-800">{entry.agentName}</span>
            <span className="min-w-0 flex-1 truncate text-xs text-stone-500" title={entry.modelLabel}>
              {entry.modelLabel || visual.english}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-stone-400">
            <span className={`rounded-full border px-2 py-0.5 ${visual.chip}`}>
              {PHASE_LABELS[entry.phase]}
            </span>
            <span>{time}</span>
          </div>
        </div>
      </header>

      {(entry.edited || entry.reused || entry.feedback) && (
        <p className="mt-2 whitespace-pre-wrap break-words text-xs text-amber-800">
          {entry.reused ? "沿用原项目 · " : ""}
          {entry.edited ? "已人工修改 " : ""}
          {entry.feedback && "补充意见 · " + entry.feedback}
        </p>
      )}
      <h3 className="mt-3 text-[15px] font-semibold leading-snug text-stone-900">{message.headline}</h3>
      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-stone-600">{message.message}</p>

      {message.keyPoints.length > 0 && (
        <ul className="mt-3 space-y-1">
          {message.keyPoints.map((point, i) => (
            <li key={i} className="flex gap-2 text-sm text-stone-600">
              <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${visual.dot}`} />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      )}

      {message.questionsForTeam.length > 0 && (
        <div className="mt-3 rounded-xl border border-stone-100 bg-stone-50 p-3">
          <div className="text-xs font-medium text-stone-500">留给团队的问题</div>
          <ul className="mt-1 space-y-1">
            {message.questionsForTeam.map((q, i) => (
              <li key={i} className="text-sm text-stone-600">
                ❓ {q}
              </li>
            ))}
          </ul>
        </div>
      )}

      {message.decision?.trim() && (
        <div className={`mt-3 flex gap-2 text-sm ${visual.accentText}`}>
          <span className="font-medium">决定：</span>
          <span className="text-stone-700">{message.decision}</span>
        </div>
      )}
      {onRerun && (
        <details className="mt-3 border-t border-stone-100 pt-2 text-xs text-stone-600">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 font-medium hover:text-amber-800">
            <LuRotateCcw aria-hidden />
            单独重跑此步
          </summary>
          <p className="my-2 leading-relaxed">
            采用当前设置，仅重新生成本步并暂停。已完成项目会另存，草稿会替换本步及其后内容。可能产生费用。
          </p>
          <textarea
            rows={2}
            className="w-full rounded-lg border border-stone-300 p-2"
            aria-label="重跑补充意见"
            placeholder="可选，描述这次想修改的地方"
            value={feedback}
            maxLength={2000}
            onChange={(e) => setFeedback(e.target.value)}
          />
          <button
            type="button"
            className="mt-2 rounded-lg bg-stone-800 px-3 py-2 text-white"
            onClick={() => onRerun(feedback)}
          >
            确认重跑
          </button>
        </details>
      )}
    </article>
  );
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}
