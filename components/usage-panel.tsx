import { LuChartNoAxesColumn, LuChevronDown } from "react-icons/lu";
import type { CallUsage } from "@/lib/studio/types";
import { PHASE_LABELS } from "@/lib/studio/agent-visuals";
import { groupedUsage, summarizeUsage, type Attempt } from "@/lib/studio/usage";

type Summary = ReturnType<typeof summarizeUsage>;
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 6 });
const priceSource = {
  reported: "接口返回",
  estimated: "单价估算",
  local: "本机 Ollama",
  unknown: "费用未知",
};
function count(field: Summary["total"]) {
  return field.value == null ? "—" : field.value.toLocaleString("zh-CN") + (field.partial ? "+" : "");
}
function cost(s: Summary) {
  const { value, partial } = s.cost;
  if (value == null) return "—";
  const tiny = value > 0 && value < 0.000001;
  const formatted = tiny ? "< $0.000001" : (s.estimated ? "≈ " : "") + usd.format(value);
  return formatted + (partial ? "+" : "");
}
function time(ms: number) {
  if (ms < 1000) return ms + " ms";
  const seconds = Math.round(ms / 100) / 10;
  if (seconds < 60) return seconds.toFixed(1) + " 秒";
  const whole = Math.round(seconds);
  return Math.floor(whole / 60) + " 分 " + (whole % 60) + " 秒";
}
function SummaryLine({ summary: s }: { summary: Summary }) {
  return (
    <span className="text-xs text-stone-500 tabular-nums">
      {count(s.total)} Token · {cost(s)} · {time(s.durationMs)}
    </span>
  );
}
export function UsageLine({ calls }: { calls: Attempt[] }) {
  return <SummaryLine summary={summarizeUsage(calls)} />;
}

export function UsagePanel({ calls }: { calls: CallUsage[] }) {
  if (!calls.length) return null;
  const s = summarizeUsage(calls);
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between text-xs text-stone-500">
        <h3 className="flex items-center gap-1.5 font-semibold text-stone-700">
          <LuChartNoAxesColumn aria-hidden size={16} />
          运行统计
        </h3>
        <span>
          {calls.length} 次请求 · 修复 {s.repairs} 次
        </span>
      </div>
      <dl className="mt-3 flex flex-wrap justify-between gap-2 border-b border-stone-100 pb-3 text-xs text-stone-500">
        {[
          ["总 Token", count(s.total)],
          ["费用（美元）", cost(s)],
          ["调用耗时", time(s.durationMs)],
        ].map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-sm text-stone-800">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-stone-500">
        输入 {count(s.input)} · 输出 {count(s.output)} · 未通过 {s.failures} 次
      </p>
      <div className="mt-2 divide-y divide-stone-100">
        {groupedUsage(calls).map((group) => {
          const a = group[group.length - 1];
          const summary = summarizeUsage(group);
          return (
            <details key={a.agentId} className="group py-2">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-1">
                <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                  <span aria-hidden>{a.emoji}</span>
                  <span className="truncate">{a.agentName}</span>
                  <LuChevronDown aria-hidden className="shrink-0 text-stone-400 group-open:rotate-180" />
                </span>
                <SummaryLine summary={summary} />
              </summary>
              <div className="mt-2 space-y-2 rounded-xl bg-stone-50 p-2.5 text-xs text-stone-600">
                <p className="font-medium">
                  输入 {count(summary.input)} · 输出 {count(summary.output)} · {group.length} 次请求
                </p>
                {group.map((c, i) => (
                  <div key={i} className="border-t border-stone-200 pt-2 leading-5">
                    <p className="break-all">{c.modelLabel}</p>
                    <p>
                      {PHASE_LABELS[c.phase]}
                      {c.repair ? " · 格式修复" : ""}
                      {c.failed ? " · 未通过" : ""}
                    </p>
                    <p>
                      输入 {c.input ?? "—"} · 输出 {c.output ?? "—"} · {priceSource[c.pricing]}
                    </p>
                    <UsageLine calls={[c]} />
                  </div>
                ))}
              </div>
            </details>
          );
        })}
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-stone-500">
        包含修复和重试，不含人工等待。
        {calls.some((c) => c.pricing === "local") && "未配置单价的本机 Ollama 按 0 美元计算。"}≈ 为估算，—
        表示缺少数据，+ 表示仅汇总已知部分。
      </p>
    </div>
  );
}
