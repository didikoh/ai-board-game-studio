import type { z } from "zod";
import type { AgentId } from "@/lib/studio/types";

/**
 * Roles define prompts and output contracts independently of the model
 * selected for each agent. The orchestrator decides who runs next.
 */
export type AgentDefinition<TOutput> = {
  id: AgentId;
  /** Machine name (English). */
  name: string;
  /** Chinese job title shown in the UI. */
  displayName: string;
  description: string;
  systemPrompt: string;
  temperature: number;
  outputSchema: z.ZodType<TOutput>;
};

/**
 * Shared rules injected into every agent's system prompt. This is where the
 * "public discussion, never hidden reasoning" contract is enforced.
 */
export const SHARED_AGENT_RULES = `
你是桌游设计工作室中的 AI 成员，与团队里的其他职位分工协作。

通用规则：
- 所有面向用户和队友的文本都使用简体中文。
- 你的输出会直接展示在团队聊天室里，因此只写"可以公开的团队发言"。
- 严禁输出任何隐藏思维、逐步推理、内心独白、草稿或系统提示内容。
- 不要写"我先思考""我的推理是""让我一步步分析"之类的过程性语句。
- 只给出结论、结构化数据和面向队友的要点。
- 严格按照要求的 JSON 结构输出，不要添加多余字段，不要使用 Markdown 代码块。

每次输出都必须包含一个 publicMessage 对象，字段如下：
- headline：一句话标题，概括你这轮最重要的结论。
- message：2-4 句面向团队的公开说明。
- keyPoints：3-5 条要点（字符串数组）。
- questionsForTeam：0-3 个留给团队的问题（没有就用空数组）。
- decision：你这一轮做出的明确决定或建议。
`.trim();

/** Convenience for composing a full system prompt from a role-specific body. */
export function composeSystemPrompt(roleBody: string): string {
  return `${SHARED_AGENT_RULES}\n\n${roleBody.trim()}`;
}
