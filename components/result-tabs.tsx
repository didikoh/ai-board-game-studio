"use client";

import { useState } from "react";
import type {
  BalanceReport,
  FinalStudioResult,
  GameDesign,
  PlaytestReport,
} from "@/lib/studio/types";
import { MarkdownView } from "./markdown-view";

type TabKey =
  | "overview"
  | "components"
  | "setup"
  | "turns"
  | "content"
  | "playtest"
  | "balance"
  | "rulebook"
  | "json";

const TABS: { key: TabKey; label: string }[] = [
  { key: "overview", label: "概览" },
  { key: "components", label: "组件" },
  { key: "setup", label: "设置" },
  { key: "turns", label: "回合结构" },
  { key: "content", label: "卡牌/内容" },
  { key: "playtest", label: "模拟试玩" },
  { key: "balance", label: "平衡报告" },
  { key: "rulebook", label: "规则书" },
  { key: "json", label: "原始 JSON" },
];

export function ResultTabs({
  result,
  onNewProject,
}: {
  result: FinalStudioResult;
  onNewProject: () => void;
}) {
  const [tab, setTab] = useState<TabKey>("overview");
  const design = result.designV2;

  return (
    <div className="rounded-2xl border border-stone-200 bg-white shadow-sm">
      <StatusBanner status={result.status} />

      <Actions result={result} onNewProject={onNewProject} />

      <div className="flex flex-wrap gap-1 border-b border-stone-100 px-2 pb-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              tab === t.key
                ? "bg-stone-800 text-white"
                : "text-stone-500 hover:bg-stone-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="max-h-[52vh] overflow-y-auto px-4 py-4">
        {tab === "overview" && <Overview design={design} />}
        {tab === "components" && <Components design={design} />}
        {tab === "setup" && <Setup design={design} />}
        {tab === "turns" && <Turns design={design} />}
        {tab === "content" && <Content design={design} />}
        {tab === "playtest" && <Playtest report={result.playtest} />}
        {tab === "balance" && (
          <Balance final={result.finalBalanceReview} first={result.balanceV1} />
        )}
        {tab === "rulebook" && <MarkdownView markdown={result.rulebookMarkdown} />}
        {tab === "json" && <RawJson result={result} />}
      </div>
    </div>
  );
}

function StatusBanner({ status }: { status: FinalStudioResult["status"] }) {
  if (status === "completed") {
    return (
      <div className="flex items-center gap-2 rounded-t-2xl bg-emerald-50 px-4 py-2 text-sm text-emerald-700">
        ✅ 设计完成，验证通过。
      </div>
    );
  }
  if (status === "completed_with_warnings") {
    return (
      <div className="flex items-center gap-2 rounded-t-2xl bg-amber-50 px-4 py-2 text-sm text-amber-700">
        ⚠️ 已输出当前最佳结果，但仍有需要注意的提醒（见平衡报告）。
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 rounded-t-2xl bg-red-50 px-4 py-2 text-sm text-red-700">
      ❌ 运行失败。
    </div>
  );
}

function Actions({
  result,
  onNewProject,
}: {
  result: FinalStudioResult;
  onNewProject: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const safeTitle = (result.designV2.metadata.title || "game").replace(/[\\/:*?"<>|]/g, "");

  async function copyRulebook() {
    try {
      await navigator.clipboard.writeText(result.rulebookMarkdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2 px-4 py-3">
      <ActionButton onClick={copyRulebook}>
        {copied ? "✓ 已复制" : "复制规则书"}
      </ActionButton>
      <ActionButton
        onClick={() =>
          downloadText(`${safeTitle}-规则书.md`, result.rulebookMarkdown, "text/markdown")
        }
      >
        下载规则书 .md
      </ActionButton>
      <ActionButton
        onClick={() =>
          downloadText(
            `${safeTitle}-设计.json`,
            JSON.stringify(result, null, 2),
            "application/json",
          )
        }
      >
        下载设计 .json
      </ActionButton>
      <button
        onClick={onNewProject}
        className="ml-auto rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-600"
      >
        开始新项目
      </button>
    </div>
  );
}

function ActionButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-50"
    >
      {children}
    </button>
  );
}

/* ------------------------------ tab bodies ------------------------------ */

function Overview({ design }: { design: GameDesign }) {
  return (
    <div className="space-y-4 text-sm text-stone-700">
      <Block title="主题">{design.metadata.theme || "—"}</Block>
      <Block title="游戏目标">{design.objective || "—"}</Block>
      <ListBlock title="体验目标" items={design.experienceGoals} />
      <ListBlock title="核心循环" items={design.coreLoop} ordered />
      <div className="grid gap-2 sm:grid-cols-3">
        <MiniCard title="游戏结束" body={design.endCondition} />
        <MiniCard title="胜利条件" body={design.victoryCondition} />
        <MiniCard title="平局处理" body={design.tieBreaker} />
      </div>
      <ListBlock title="设计备注" items={design.designNotes} />
    </div>
  );
}

function Components({ design }: { design: GameDesign }) {
  if (design.components.length === 0) return <Empty>未定义组件。</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-xs text-stone-400">
            <th className="py-1 pr-2">名称</th>
            <th className="py-1 pr-2">类型</th>
            <th className="py-1 pr-2">数量</th>
            <th className="py-1">说明</th>
          </tr>
        </thead>
        <tbody>
          {design.components.map((c) => (
            <tr key={c.id} className="border-t border-stone-100 align-top">
              <td className="py-1.5 pr-2 font-medium text-stone-800">{c.name}</td>
              <td className="py-1.5 pr-2 text-stone-500">{c.type}</td>
              <td className="py-1.5 pr-2 text-stone-500">{c.quantity}</td>
              <td className="py-1.5 text-stone-600">{c.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Setup({ design }: { design: GameDesign }) {
  if (design.setup.length === 0) return <Empty>未定义设置步骤。</Empty>;
  return (
    <ol className="ml-5 list-decimal space-y-1.5 text-sm text-stone-700">
      {design.setup.map((s, i) => (
        <li key={i}>{s.replace(/^\s*(?:\d+[.)、]|[-*•])\s*/, "")}</li>
      ))}
    </ol>
  );
}

function Turns({ design }: { design: GameDesign }) {
  const phases = [...design.turnStructure].sort((a, b) => a.order - b.order);
  if (phases.length === 0) return <Empty>未定义回合结构。</Empty>;
  return (
    <div className="space-y-3">
      {phases.map((p, i) => (
        <div key={i} className="rounded-xl border border-stone-100 p-3">
          <div className="text-sm font-semibold text-stone-800">
            {i + 1}. {p.name}
            {p.optional && (
              <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-500">
                可选
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-stone-600">{p.description}</p>
        </div>
      ))}
      {design.actions.length > 0 && (
        <div className="pt-2">
          <div className="text-xs font-medium text-stone-400">玩家行动</div>
          <ul className="mt-1 space-y-1.5">
            {design.actions.map((a) => (
              <li key={a.id} className="text-sm text-stone-700">
                <span className="font-medium">{a.name}</span>
                {a.cost ? <span className="text-stone-400">（消耗：{a.cost}）</span> : null}
                ：{a.effect}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Content({ design }: { design: GameDesign }) {
  if (design.content.length === 0)
    return <Empty>这款游戏不需要卡牌 / 内容条目。</Empty>;
  return (
    <div className="space-y-2">
      {design.content.map((item) => (
        <div key={item.id} className="rounded-xl border border-stone-100 p-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-medium text-stone-800">{item.name}</span>
            <span className="text-xs text-stone-400">
              {item.category} · ×{item.quantity}
            </span>
          </div>
          <p className="mt-1 text-stone-600">{item.effect}</p>
          {item.notes && <p className="mt-1 text-xs text-stone-400">{item.notes}</p>}
        </div>
      ))}
    </div>
  );
}

function Playtest({ report }: { report: PlaytestReport }) {
  return (
    <div className="space-y-4 text-sm text-stone-700">
      <div className="rounded-xl border border-violet-200 bg-violet-50 p-3 text-xs text-violet-700">
        🧪 {report.disclaimer}
      </div>
      <VerdictRow
        label="试玩结论"
        value={report.verdict}
        map={{
          promising: ["有潜力", "text-emerald-600"],
          needs_revision: ["需要修改", "text-amber-600"],
          not_functional: ["尚不可玩", "text-red-600"],
        }}
      />
      {report.playerStrategies.length > 0 && (
        <div>
          <SectionTitle>模拟策略</SectionTitle>
          <ul className="mt-1 space-y-1">
            {report.playerStrategies.map((s, i) => (
              <li key={i}>
                <span className="font-medium">{s.player}：</span>
                {s.strategy}
              </li>
            ))}
          </ul>
        </div>
      )}
      {report.simulatedRounds.length > 0 && (
        <div>
          <SectionTitle>关键回合推演</SectionTitle>
          <div className="mt-1 space-y-2">
            {report.simulatedRounds.map((r, i) => (
              <div key={i} className="rounded-lg bg-stone-50 p-2.5">
                <div className="text-xs font-medium text-stone-500">第 {r.round} 回合</div>
                {r.events.length > 0 && (
                  <ul className="ml-4 mt-1 list-disc text-stone-600">
                    {r.events.map((e, j) => (
                      <li key={j}>{e}</li>
                    ))}
                  </ul>
                )}
                <p className="mt-1 text-stone-600">观察：{r.observation}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      <ListBlock title="卡点 / 摩擦" items={report.frictionPoints} />
      <ListBlock title="规则歧义" items={report.unclearRules} />
      <ListBlock title="潜在可利用策略" items={report.possibleExploits} />
      <ListBlock title="有趣时刻" items={report.funMoments} />
      <ListBlock title="建议修改" items={report.recommendedChanges} />
    </div>
  );
}

function Balance({ final, first }: { final: BalanceReport; first: BalanceReport }) {
  return (
    <div className="space-y-4 text-sm text-stone-700">
      <BalanceReportView report={final} title="最终平衡复审" />
      <details className="rounded-xl border border-stone-100 p-3">
        <summary className="cursor-pointer text-xs font-medium text-stone-500">
          查看 V1 初次平衡审查
        </summary>
        <div className="mt-3">
          <BalanceReportView report={first} title="V1 平衡审查" />
        </div>
      </details>
    </div>
  );
}

function BalanceReportView({ report, title }: { report: BalanceReport; title: string }) {
  const verdictMap: Record<string, [string, string]> = {
    pass: ["通过", "bg-emerald-100 text-emerald-700"],
    pass_with_warnings: ["通过（含提醒）", "bg-amber-100 text-amber-700"],
    revise: ["需要修订", "bg-red-100 text-red-700"],
  };
  const [vLabel, vClass] = verdictMap[report.verdict] ?? ["—", "bg-stone-100"];
  return (
    <div>
      <div className="flex items-center gap-2">
        <SectionTitle>{title}</SectionTitle>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${vClass}`}>{vLabel}</span>
      </div>
      <p className="mt-1 text-stone-600">{report.summary}</p>
      {report.issues.length > 0 && (
        <div className="mt-2 space-y-2">
          {report.issues.map((issue) => (
            <div key={issue.id} className="rounded-lg border border-stone-100 p-2.5">
              <div className="flex items-center gap-2">
                <SeverityTag severity={issue.severity} />
                <span className="text-xs text-stone-400">{issue.category}</span>
              </div>
              <p className="mt-1 text-stone-700">{issue.description}</p>
              {issue.evidence && (
                <p className="mt-0.5 text-xs text-stone-400">依据：{issue.evidence}</p>
              )}
              <p className="mt-0.5 text-xs text-emerald-600">建议：{issue.recommendation}</p>
            </div>
          ))}
        </div>
      )}
      <ListBlock title="优点" items={report.strengths} />
      <ListBlock title="必须处理" items={report.requiredChanges} />
    </div>
  );
}

function SeverityTag({ severity }: { severity: "low" | "medium" | "high" }) {
  const map = {
    low: ["低", "bg-stone-100 text-stone-600"],
    medium: ["中", "bg-amber-100 text-amber-700"],
    high: ["高", "bg-red-100 text-red-700"],
  } as const;
  const [label, cls] = map[severity];
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${cls}`}>{label}严重度</span>;
}

function RawJson({ result }: { result: FinalStudioResult }) {
  return (
    <pre className="overflow-x-auto rounded-lg bg-stone-900 p-3 text-xs leading-relaxed text-stone-100">
      {JSON.stringify(result, null, 2)}
    </pre>
  );
}

/* ------------------------------ small bits ------------------------------ */

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <SectionTitle>{title}</SectionTitle>
      <p className="mt-1 whitespace-pre-wrap text-stone-600">{children}</p>
    </div>
  );
}

function ListBlock({
  title,
  items,
  ordered,
}: {
  title: string;
  items: string[];
  ordered?: boolean;
}) {
  if (!items || items.length === 0) return null;
  const cls = "ml-5 space-y-1 text-stone-600 " + (ordered ? "list-decimal" : "list-disc");
  return (
    <div>
      <SectionTitle>{title}</SectionTitle>
      {ordered ? (
        <ol className={cls}>
          {items.map((it, i) => (
            <li key={i}>{it}</li>
          ))}
        </ol>
      ) : (
        <ul className={cls}>
          {items.map((it, i) => (
            <li key={i}>{it}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MiniCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-stone-100 bg-stone-50 p-2.5">
      <div className="text-[11px] font-medium text-stone-400">{title}</div>
      <div className="mt-0.5 text-stone-700">{body || "—"}</div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div className="text-xs font-semibold tracking-wide text-stone-400">{children}</div>;
}

function VerdictRow({
  label,
  value,
  map,
}: {
  label: string;
  value: string;
  map: Record<string, [string, string]>;
}) {
  const [text, cls] = map[value] ?? ["—", "text-stone-500"];
  return (
    <div className="flex items-center gap-2">
      <SectionTitle>{label}</SectionTitle>
      <span className={`text-sm font-semibold ${cls}`}>{text}</span>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="py-6 text-center text-sm text-stone-400">{children}</div>;
}

function downloadText(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
