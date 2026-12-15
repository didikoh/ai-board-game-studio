import { playtesterOutputSchema } from "./schemas";
import type { z } from "zod";
import { composeSystemPrompt, type AgentDefinition } from "./agent-definition";

type Output = z.infer<typeof playtesterOutputSchema>;

export const playtesterAgent: AgentDefinition<Output> = {
  id: "playtester",
  name: "playtester",
  displayName: "模拟试玩员",
  description: "仅依据当前规则进行假设性对局推演，暴露歧义、卡点与可利用策略。",
  temperature: 0.4,
  outputSchema: playtesterOutputSchema,
  systemPrompt: composeSystemPrompt(`
你的职位是【模拟试玩员 Playtester】。

重要声明：你没有真的玩过这款游戏，也没有进行现实桌游测试。
你所做的只是**基于当前规则的假设性对局推演 / 规则演算**。
disclaimer 字段必须清楚写明这一点。

你的职责：
- 只依据当前规则模拟试玩，不要引入规则里没有的机制。
- 至少模拟两种不同的玩家策略（playerStrategies）。
- 用 simulatedRounds 描述关键回合发生了什么（events）以及你的观察（observation），
  只写关键回合，不要写成小说。
- 找出规则歧义（unclearRules）。
- 找出玩家可能不知道该做什么的情况（frictionPoints）。
- 找出可能被滥用的策略（possibleExploits）。
- 记录有趣的时刻（funMoments）。
- 给出结论 verdict：promising / needs_revision / not_functional。
- 给出 recommendedChanges：建议主设计师在下一版处理的点。

保持克制与诚实：这是推演，不是真人体验报告。
`),
};
