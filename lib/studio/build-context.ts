import type {
  BalanceReport,
  CreativeDirection,
  DesignRequest,
  GameDesign,
  PlaytestReport,
} from "@/agents/schemas";
import type { ValidationReport } from "./types";

/**
 * Builds the *minimal* user-facing context each agent needs. We deliberately do
 * NOT replay the full conversation to every agent — each one receives only the
 * artifacts relevant to its job, keeping prompts small and stable for a small
 * local model.
 */

const COMPLEXITY_LABELS: Record<string, string> = {
  party: "聚会级",
  light: "轻量",
  medium: "中量",
  heavy: "重度",
};

export function buildRequestBlock(request: DesignRequest): string {
  const lines = [`【用户桌游需求】`, request.brief.trim(), "", "【附加设置】"];
  lines.push(`- 玩家人数：${request.playerCount || "未指定（由你判断）"}`);
  lines.push(
    `- 游戏时长：${request.durationMinutes ? `${request.durationMinutes} 分钟` : "未指定（由你判断）"}`,
  );
  lines.push(
    `- 复杂度：${request.complexity ? COMPLEXITY_LABELS[request.complexity] : "未指定（由你判断）"}`,
  );
  lines.push(`- 游戏类型：${request.gameType || "自动决定"}`);
  if (request.specialRequirements?.trim()) {
    lines.push("", "【特别要求（必须遵守）】", request.specialRequirements.trim());
  }
  return lines.join("\n");
}

export function directorContext(request: DesignRequest): string {
  return [
    buildRequestBlock(request),
    "",
    "请作为创意总监，输出 publicMessage 与 direction。",
  ].join("\n");
}

export function leadDesignerV1Context(
  request: DesignRequest,
  direction: CreativeDirection,
): string {
  return [
    buildRequestBlock(request),
    "",
    "【创意总监给出的方向】",
    compactDirection(direction),
    "",
    "请据此设计第一版（V1）完整桌游，输出 publicMessage 与 design。metadata.version 填 \"v1\"。",
  ].join("\n");
}

export function balanceContext(
  request: DesignRequest,
  design: GameDesign,
  isFinal = false,
  validation?: ValidationReport,
): string {
  const parts = [
    `【待审查的设计（${isFinal ? "V2 / 最终候选" : "V1"}）】`,
    json(design),
  ];
  if (request.specialRequirements?.trim()) {
    parts.push("", "【必须遵守的特别要求】", request.specialRequirements.trim());
  }
  if (isFinal && validation) {
    parts.push("", "【程序自动验证结果】", compactValidation(validation));
    parts.push(
      "",
      "这是发布前的最终平衡复审。请给出最终 verdict，并确认此前的高严重度问题是否已被解决。",
    );
  } else {
    parts.push("", "请审查这版设计，输出 publicMessage 与 report。");
  }
  return parts.join("\n");
}

export function playtestContext(
  design: GameDesign,
  balance: BalanceReport,
): string {
  return [
    "【当前规则（V1）】",
    json(design),
    "",
    "【平衡分析师的关注点】",
    compactBalance(balance),
    "",
    "请只依据以上规则进行假设性对局推演，输出 publicMessage 与 report。记得在 disclaimer 中声明这是模拟推演。",
  ].join("\n");
}

export function leadDesignerV2Context(
  request: DesignRequest,
  direction: CreativeDirection,
  designV1: GameDesign,
  balanceV1: BalanceReport,
  playtest: PlaytestReport,
): string {
  return [
    buildRequestBlock(request),
    "",
    "【设计方向要点】",
    compactDirection(direction),
    "",
    "【上一版设计（V1）】",
    json(designV1),
    "",
    "【平衡分析反馈】",
    compactBalance(balanceV1),
    "",
    "【模拟试玩反馈】",
    compactPlaytest(playtest),
    "",
    "请产出改进后的第二版（V2）完整设计：针对高优先级反馈做出明确修改，保留可行部分。",
    "输出 publicMessage 与 design，并在 publicMessage 中说明你改了什么、为什么。metadata.version 填 \"v2\"。",
  ].join("\n");
}

export function rulebookContext(
  design: GameDesign,
  finalReview: BalanceReport,
  playtest: PlaytestReport,
): string {
  return [
    "【最终设计（V2）】",
    json(design),
    "",
    "【最终平衡复审要点】",
    compactBalance(finalReview),
    "",
    `【模拟试玩声明供参考】\n${playtest.disclaimer}`,
    "",
    "请把以上最终设计整理为规则书结构化内容，输出 publicMessage 与 rulebook。不要新增核心机制。",
  ].join("\n");
}

/* ---- compact serialisers (keep prompts small) --------------------------- */

function compactDirection(d: CreativeDirection): string {
  return json({
    coreExperience: d.coreExperience,
    designGoals: d.designGoals,
    designPrinciples: d.designPrinciples,
    mustInclude: d.mustInclude,
    mustAvoid: d.mustAvoid,
    briefForTeam: d.briefForTeam,
  });
}

function compactBalance(r: BalanceReport): string {
  return json({
    verdict: r.verdict,
    summary: r.summary,
    issues: r.issues.map((i) => ({
      severity: i.severity,
      category: i.category,
      description: i.description,
      recommendation: i.recommendation,
    })),
    requiredChanges: r.requiredChanges,
  });
}

function compactPlaytest(p: PlaytestReport): string {
  return json({
    verdict: p.verdict,
    frictionPoints: p.frictionPoints,
    unclearRules: p.unclearRules,
    possibleExploits: p.possibleExploits,
    recommendedChanges: p.recommendedChanges,
  });
}

function compactValidation(v: ValidationReport): string {
  return json({
    passed: v.passed,
    score: v.score,
    errors: v.errors,
    warnings: v.warnings,
  });
}

function json(value: unknown): string {
  return JSON.stringify(value, null, 2);
}
