import { useState } from "react";
import { LuCirclePause, LuRotateCcw, LuPlay } from "react-icons/lu";
import type { DraftRun, RunControl } from "@/lib/studio/types";
import { stepOutput } from "@/lib/studio/review";
import { PHASE_LABELS } from "@/lib/studio/agent-visuals";

export function StudioReview({
  draft,
  onSubmit,
  running,
}: {
  draft: DraftRun;
  onSubmit: (control: RunControl) => void;
  running: boolean;
}) {
  const previous = draft.agentMessages.at(-1);
  const next = draft.plan[draft.agentMessages.length];
  const original = previous ? JSON.stringify(stepOutput(draft, previous), null, 2) : "";
  const [text, setText] = useState(original);
  const [feedback, setFeedback] = useState(draft.pendingFeedback ?? "");
  const [error, setError] = useState("");
  function submit(review: boolean) {
    let edit: unknown;
    if (text !== original) {
      try {
        edit = JSON.parse(text);
      } catch {
        setError("修改后的 JSON 无法解析，请检查引号和逗号。");
        return;
      }
    }
    setError("");
    onSubmit({ review, edit, feedback });
  }
  return (
    <div className="shrink-0 max-h-[55%] overflow-auto border-t border-amber-200 bg-amber-50/90 p-4 text-sm">
      <h3 className="flex items-center gap-2 font-semibold text-amber-950">
        {draft.status === "paused" ? <LuCirclePause aria-hidden /> : <LuRotateCcw aria-hidden />}
        {draft.status === "paused"
          ? "等待你确认"
          : draft.status === "failed"
            ? "可从失败处重试"
            : "可继续上次设计"}
        <span className="ml-auto text-xs font-normal">
          {draft.agentMessages.length} / {draft.plan.length}
        </span>
      </h3>
      <p className="mt-1 text-xs text-stone-600">
        {next
          ? `下一步 · ${next.agentName} · ${PHASE_LABELS[next.phase]}`
          : "确认后将整理最终规则书，无需再次调用模型。"}
      </p>
      {previous && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs font-medium text-amber-900">
            查看或修改 {previous.agentName} 的完整输出 {text !== original ? "· 已修改" : ""}
          </summary>
          <p className="my-2 text-xs text-stone-600">
            保留字段结构，修改会在继续时生效。若想重新生成，可在上方发言选择「单独重跑此步」。
          </p>
          <textarea
            aria-label="修改本步 JSON"
            className="w-full rounded-lg border border-stone-300 bg-white p-2 font-mono text-xs"
            rows={9}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError("");
            }}
          />
          <button
            type="button"
            className="text-xs underline"
            onClick={() => {
              setText(original);
              setError("");
            }}
          >
            撤销编辑
          </button>
        </details>
      )}
      {next && (
        <textarea
          aria-label="下一步补充意见"
          maxLength={2000}
          rows={2}
          className="mt-2 block w-full rounded-lg border border-amber-200 bg-white p-2 text-sm"
          placeholder="可选，给下一位成员补充意见"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
        />
      )}
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={running}
          className="flex min-h-10 items-center gap-2 rounded-xl bg-amber-400 px-4 font-semibold text-amber-950 disabled:opacity-50"
          onClick={() => submit(!!next)}
        >
          <LuPlay aria-hidden />
          {!next ? "确认完成" : draft.status === "failed" ? "重试失败步骤" : "继续一步"}
        </button>
        {next && (
          <button
            type="button"
            disabled={running}
            className="min-h-10 rounded-xl border border-amber-200 bg-white px-3 disabled:opacity-50"
            onClick={() => submit(false)}
          >
            自动运行至结束
          </button>
        )}
      </div>
    </div>
  );
}
