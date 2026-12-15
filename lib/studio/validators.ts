import type { BalanceReport, GameDesign } from "@/agents/schemas";
import type { ValidationCheck, ValidationReport } from "./types";

type Severity = "error" | "warning";

type CheckSpec = {
  id: string;
  label: string;
  severity: Severity;
  passed: boolean;
  message: string;
};

const ERROR_WEIGHT = 2;
const WARNING_WEIGHT = 1;

/**
 * Deterministic validation of a game design. The score (0..100) and pass/fail
 * are computed ONLY here in TypeScript — never by a model. `balanceV1` (the
 * first balance review) is used purely to raise a "please verify" warning when
 * high-severity issues were reported, so a human can confirm V2 addressed them.
 */
export function validateGameDesign(
  design: GameDesign,
  balanceV1?: BalanceReport,
): ValidationReport {
  const componentIds = design.components.map((c) => c.id);
  const actionIds = design.actions.map((a) => a.id);
  const resourceIds = design.resources.map((r) => r.id);
  const contentIds = design.content.map((c) => c.id);
  const turnOrders = design.turnStructure.map((t) => t.order);
  const highIssues = (balanceV1?.issues ?? []).filter((i) => i.severity === "high");

  const specs: CheckSpec[] = [
    // --- errors (structural correctness) ---
    err("title-exists", "游戏标题存在", nonEmpty(design.metadata.title), "游戏标题为空。"),
    err("min-players-positive", "最少玩家数大于 0", design.audience.minPlayers > 0, "最少玩家数必须大于 0。"),
    err(
      "max-players-valid",
      "最大玩家数 ≥ 最少玩家数",
      design.audience.maxPlayers >= design.audience.minPlayers,
      "最大玩家数不能小于最少玩家数。",
    ),
    err("duration-positive", "游戏时长大于 0", design.audience.estimatedMinutes > 0, "预计游戏时长必须大于 0。"),
    err("objective-exists", "游戏目标存在", nonEmpty(design.objective), "缺少游戏目标（objective）。"),
    err("setup-has-steps", "设置步骤至少一步", design.setup.length >= 1, "缺少游戏设置步骤。"),
    err(
      "turn-structure-has-phases",
      "回合结构至少一个阶段",
      design.turnStructure.length >= 1,
      "回合结构至少要有一个阶段。",
    ),
    err("end-condition-exists", "结束条件存在", nonEmpty(design.endCondition), "缺少游戏结束条件。"),
    err("victory-condition-exists", "胜利条件存在", nonEmpty(design.victoryCondition), "缺少胜利条件。"),
    err("tie-breaker-exists", "平局处理存在", nonEmpty(design.tieBreaker), "缺少平局处理规则。"),
    err(
      "component-ids-unique",
      "组件 ID 唯一",
      isUnique(componentIds),
      `组件 ID 存在重复：${duplicates(componentIds).join("、")}`,
    ),
    err(
      "action-ids-unique",
      "行动 ID 唯一",
      isUnique(actionIds),
      `行动 ID 存在重复：${duplicates(actionIds).join("、")}`,
    ),
    err(
      "resource-ids-unique",
      "资源 ID 唯一",
      isUnique(resourceIds),
      `资源 ID 存在重复：${duplicates(resourceIds).join("、")}`,
    ),
    err(
      "content-ids-unique",
      "内容 ID 唯一",
      isUnique(contentIds),
      `内容 ID 存在重复：${duplicates(contentIds).join("、")}`,
    ),
    err(
      "quantities-non-negative",
      "数量非负",
      [...design.components, ...design.content].every((x) => x.quantity >= 0),
      "存在负数的数量（quantity）。",
    ),
    err(
      "turn-order-unique",
      "回合阶段顺序不重复",
      isUnique(turnOrders.map(String)),
      `回合阶段 order 存在重复：${duplicates(turnOrders.map(String)).join("、")}`,
    ),

    // --- warnings (quality / completeness) ---
    warn("core-loop-present", "核心循环已定义", design.coreLoop.length >= 1, "核心循环（coreLoop）为空。"),
    warn(
      "experience-goals-present",
      "体验目标已定义",
      design.experienceGoals.length >= 1,
      "缺少体验目标（experienceGoals）。",
    ),
    warn("components-present", "至少有一个组件", design.components.length >= 1, "没有定义任何游戏组件。"),
    warn("tagline-present", "标语存在", nonEmpty(design.metadata.tagline), "缺少一句话标语（tagline）。"),
    warn("theme-present", "主题存在", nonEmpty(design.metadata.theme), "缺少主题（theme）。"),
    warn(
      "action-effects-present",
      "行动效果均已描述",
      design.actions.every((a) => nonEmpty(a.effect)),
      "存在没有描述效果的玩家行动。",
    ),
    warn(
      "high-issues-resolved",
      "无待确认的高严重度平衡问题",
      highIssues.length === 0,
      `平衡分析在 V1 提出了 ${highIssues.length} 个高严重度问题，请确认 V2 是否已处理。`,
    ),
  ];

  const checks: ValidationCheck[] = specs.map((s) => ({
    id: s.id,
    label: s.label,
    passed: s.passed,
    message: s.passed ? "通过" : s.message,
  }));

  const errors = specs.filter((s) => !s.passed && s.severity === "error").map((s) => s.message);
  const warnings = specs.filter((s) => !s.passed && s.severity === "warning").map((s) => s.message);

  const totalWeight = specs.reduce((sum, s) => sum + weight(s.severity), 0);
  const earnedWeight = specs
    .filter((s) => s.passed)
    .reduce((sum, s) => sum + weight(s.severity), 0);
  const score = totalWeight === 0 ? 100 : Math.round((earnedWeight / totalWeight) * 100);

  return {
    passed: errors.length === 0,
    score,
    checks,
    warnings,
    errors,
  };
}

function weight(severity: Severity): number {
  return severity === "error" ? ERROR_WEIGHT : WARNING_WEIGHT;
}

function err(id: string, label: string, passed: boolean, message: string): CheckSpec {
  return { id, label, severity: "error", passed, message };
}

function warn(id: string, label: string, passed: boolean, message: string): CheckSpec {
  return { id, label, severity: "warning", passed, message };
}

function nonEmpty(value: string | undefined | null): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function isUnique(ids: string[]): boolean {
  return new Set(ids).size === ids.length;
}

function duplicates(ids: string[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) dupes.add(id);
    seen.add(id);
  }
  return [...dupes];
}
