import type { AgentId, MemberId, StudioPhase } from "./types";

export type AgentVisual = {
  emoji: string;
  displayName: string;
  english: string;
  /** Full Tailwind class strings (literal, so they survive purge). */
  avatarBg: string;
  avatarText: string;
  border: string;
  accentText: string;
  dot: string;
  chip: string;
};

export const AGENT_VISUALS: Record<AgentId, AgentVisual> = {
  "creative-director": {
    emoji: "💡",
    displayName: "创意总监",
    english: "Creative Director",
    avatarBg: "bg-amber-100",
    avatarText: "text-amber-700",
    border: "border-amber-200",
    accentText: "text-amber-700",
    dot: "bg-amber-500",
    chip: "bg-amber-50 text-amber-700 border-amber-200",
  },
  "lead-designer": {
    emoji: "🎲",
    displayName: "主桌游设计师",
    english: "Lead Game Designer",
    avatarBg: "bg-emerald-100",
    avatarText: "text-emerald-700",
    border: "border-emerald-200",
    accentText: "text-emerald-700",
    dot: "bg-emerald-500",
    chip: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  "balance-analyst": {
    emoji: "⚖️",
    displayName: "平衡分析师",
    english: "Balance Analyst",
    avatarBg: "bg-sky-100",
    avatarText: "text-sky-700",
    border: "border-sky-200",
    accentText: "text-sky-700",
    dot: "bg-sky-500",
    chip: "bg-sky-50 text-sky-700 border-sky-200",
  },
  playtester: {
    emoji: "🎮",
    displayName: "模拟试玩员",
    english: "Playtester",
    avatarBg: "bg-violet-100",
    avatarText: "text-violet-700",
    border: "border-violet-200",
    accentText: "text-violet-700",
    dot: "bg-violet-500",
    chip: "bg-violet-50 text-violet-700 border-violet-200",
  },
  "rulebook-editor": {
    emoji: "📖",
    displayName: "规则书编辑",
    english: "Rulebook Editor",
    avatarBg: "bg-rose-100",
    avatarText: "text-rose-700",
    border: "border-rose-200",
    accentText: "text-rose-700",
    dot: "bg-rose-500",
    chip: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

export function memberVisual(id: MemberId) {
  return AGENT_VISUALS[id as AgentId] ?? AGENT_VISUALS.playtester;
}

export const PHASE_LABELS: Record<StudioPhase, string> = {
  advisor: "专项建议",
  direction: "分析需求 · 确立方向",
  design_v1: "输出第一版设计（V1）",
  balance_v1: "审查 V1 平衡",
  playtest: "模拟试玩 V1",
  design_v2: "根据反馈修订为 V2",
  validation: "程序自动验证",
  final_balance: "最终平衡复审",
  rulebook: "整理最终规则书",
};

/** Ordered pipeline used to render the run timeline / progress. */
export const PHASE_ORDER: { phase: StudioPhase; agentId: AgentId }[] = [
  { phase: "direction", agentId: "creative-director" },
  { phase: "design_v1", agentId: "lead-designer" },
  { phase: "balance_v1", agentId: "balance-analyst" },
  { phase: "playtest", agentId: "playtester" },
  { phase: "design_v2", agentId: "lead-designer" },
  { phase: "validation", agentId: "lead-designer" },
  { phase: "final_balance", agentId: "balance-analyst" },
  { phase: "rulebook", agentId: "rulebook-editor" },
];

export const COMPLEXITY_LABELS: Record<string, string> = {
  party: "聚会级",
  light: "轻量",
  medium: "中量",
  heavy: "重度",
};

export const STATUS_LABELS: Record<string, string> = {
  paused: "待确认",
  cancelled: "已取消",
  completed: "已完成",
  completed_with_warnings: "完成（含提醒）",
  failed: "失败",
};
