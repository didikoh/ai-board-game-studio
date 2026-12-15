import type {
  BalanceReport,
  GameDesign,
  PlaytestReport,
  RulebookSections,
} from "@/agents/schemas";

/** A fully valid, complete design — passes every deterministic check (score 100). */
export function makeDesign(overrides: Partial<GameDesign> = {}): GameDesign {
  return {
    metadata: {
      title: "猫爪争箱记",
      tagline: "抢下最好的纸箱，成为猫界霸主！",
      theme: "猫咪争夺纸箱",
      version: "v2",
    },
    audience: {
      minPlayers: 2,
      maxPlayers: 4,
      estimatedMinutes: 15,
      complexity: "light",
    },
    experienceGoals: ["轻松欢乐", "快速上手"],
    objective: "在牌堆耗尽时占据最多纸箱分数。",
    coreLoop: ["抽卡", "打出行动", "结算纸箱"],
    components: [
      { id: "card-box", name: "纸箱卡", type: "card", quantity: 20, description: "带分值的纸箱。" },
      { id: "token-cat", name: "猫咪指示物", type: "token", quantity: 4, description: "代表玩家。" },
    ],
    setup: ["洗混纸箱卡堆成中央牌堆。", "每人抽 3 张手牌。"],
    turnStructure: [
      { order: 1, name: "抽牌", description: "抽一张手牌。", optional: false },
      { order: 2, name: "行动", description: "打出一张行动卡。", optional: false },
    ],
    actions: [
      { id: "act-claim", name: "占领", effect: "占领一个纸箱。", cost: "1 张手牌", restrictions: [] },
      { id: "act-swap", name: "调包", effect: "与相邻纸箱交换。", restrictions: ["每回合一次"] },
    ],
    resources: [
      { id: "res-treat", name: "小鱼干", purpose: "触发特殊行动。", minimum: 0, maximum: 5 },
    ],
    content: [
      { id: "content-hiss", name: "哈气", category: "行动卡", effect: "驱赶一只相邻猫咪。", quantity: 6 },
    ],
    endCondition: "当中央牌堆抽完时，本局结束。",
    victoryCondition: "纸箱总分最高者获胜。",
    tieBreaker: "手牌较多者获胜。",
    examples: [{ title: "开局示例", description: "小明抽卡后占领 3 分纸箱。" }],
    designNotes: ["数值保持在低位以适配 15 分钟时长。"],
    ...overrides,
  };
}

export function makeBalanceReport(overrides: Partial<BalanceReport> = {}): BalanceReport {
  return {
    verdict: "pass",
    summary: "整体平衡良好。",
    issues: [],
    strengths: ["节奏明快"],
    requiredChanges: [],
    ...overrides,
  };
}

export function makePlaytest(overrides: Partial<PlaytestReport> = {}): PlaytestReport {
  return {
    disclaimer: "本报告为 AI 基于规则的假设性推演，并非真人实机测试。",
    playerStrategies: [{ player: "玩家A", strategy: "抢高分纸箱" }],
    simulatedRounds: [{ round: 1, events: ["占领纸箱"], observation: "开局争夺激烈。" }],
    frictionPoints: [],
    unclearRules: [],
    possibleExploits: [],
    funMoments: ["调包制造混乱"],
    verdict: "promising",
    recommendedChanges: [],
    ...overrides,
  };
}

export function makeRulebookSections(
  overrides: Partial<RulebookSections> = {},
): RulebookSections {
  return {
    introParagraph: "一款关于猫咪抢纸箱的欢乐小游戏。",
    objectiveText: "占据最多纸箱分数。",
    setupSteps: ["洗牌", "发牌"],
    turnExample: "小明抽牌、占领 3 分纸箱，回合结束。",
    faq: [{ question: "可以弃牌吗？", answer: "不可以。" }],
    glossary: [{ term: "纸箱", definition: "带分值的目标卡。" }],
    designNotes: ["保持轻量。"],
    ...overrides,
  };
}
