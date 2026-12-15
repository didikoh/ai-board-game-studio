import type {
  Complexity,
  GameComponent,
  GameDesign,
  PlaytestReport,
  RulebookSections,
} from "@/agents/schemas";

const COMPLEXITY_LABELS: Record<Complexity, string> = {
  party: "聚会级（Party）",
  light: "轻量（Light）",
  medium: "中量（Medium）",
  heavy: "重度（Heavy）",
};

const COMPONENT_TYPE_LABELS: Record<GameComponent["type"], string> = {
  card: "卡牌",
  token: "指示物",
  board: "主板",
  tile: "板块",
  dice: "骰子",
  marker: "标记",
  other: "其他",
};

/**
 * Assemble the final human-readable Markdown rulebook deterministically from the
 * final design + the editor's structured sections + the playtest disclaimer.
 *
 * The rulebook intentionally contains NO agent discussion, system prompts, JSON,
 * or unresolved drafts — only finished, player-facing rules.
 */
export function buildRulebookMarkdown(
  design: GameDesign,
  sections: RulebookSections,
  playtest: PlaytestReport,
): string {
  const { metadata, audience } = design;
  const players =
    audience.minPlayers === audience.maxPlayers
      ? `${audience.minPlayers} 人`
      : `${audience.minPlayers}–${audience.maxPlayers} 人`;

  const setupSteps = pick(sections.setupSteps, design.setup);
  const designNotes = pick(sections.designNotes, design.designNotes);

  const out: string[] = [];

  out.push(`# ${orDash(metadata.title)}`);
  out.push("");
  out.push(`> ${orDash(metadata.tagline)}`);
  if (nonEmpty(sections.introParagraph)) {
    out.push("");
    out.push(sections.introParagraph.trim());
  }

  out.push("");
  out.push("## 游戏信息");
  out.push("");
  out.push(`- **玩家人数**：${players}`);
  out.push(`- **游戏时间**：约 ${audience.estimatedMinutes} 分钟`);
  out.push(`- **游戏复杂度**：${COMPLEXITY_LABELS[audience.complexity]}`);
  out.push(`- **主题 / 类型**：${orDash(metadata.theme)}`);

  out.push("");
  out.push("## 游戏目标");
  out.push("");
  out.push(orDash(pickText(sections.objectiveText, design.objective)));

  out.push("");
  out.push("## 游戏组件");
  out.push("");
  if (design.components.length === 0) {
    out.push("- （暂未列出组件）");
  } else {
    for (const c of design.components) {
      const type = COMPONENT_TYPE_LABELS[c.type] ?? c.type;
      out.push(`- **${orDash(c.name)}** ×${c.quantity}（${type}）：${orDash(c.description)}`);
    }
  }

  if (design.content.length > 0) {
    out.push("");
    out.push("## 卡牌 / 内容");
    out.push("");
    for (const item of design.content) {
      const notes = nonEmpty(item.notes) ? `（${item.notes}）` : "";
      out.push(`- **${orDash(item.name)}**（${item.category}）×${item.quantity}：${orDash(item.effect)}${notes}`);
    }
  }

  out.push("");
  out.push("## 游戏设置");
  out.push("");
  if (setupSteps.length === 0) {
    out.push("1. （暂未列出设置步骤）");
  } else {
    setupSteps.forEach((step, i) => out.push(`${i + 1}. ${stripLeadingMarker(step)}`));
  }

  out.push("");
  out.push("## 回合结构");
  out.push("");
  const phases = [...design.turnStructure].sort((a, b) => a.order - b.order);
  if (phases.length === 0) {
    out.push("（暂未列出回合结构）");
  } else {
    phases.forEach((p, i) => {
      const optional = p.optional ? "（可选）" : "";
      out.push(`### ${i + 1}. ${orDash(p.name)}${optional}`);
      out.push("");
      out.push(orDash(p.description));
      out.push("");
    });
  }

  out.push("## 玩家行动");
  out.push("");
  if (design.actions.length === 0) {
    out.push("- （暂未列出玩家行动）");
  } else {
    for (const a of design.actions) {
      const cost = nonEmpty(a.cost) ? `（消耗：${a.cost}）` : "";
      out.push(`- **${orDash(a.name)}**${cost}：${orDash(a.effect)}`);
      if (a.restrictions.length > 0) {
        out.push(`  - 限制：${a.restrictions.join("；")}`);
      }
    }
  }

  out.push("");
  out.push("## 游戏结束");
  out.push("");
  out.push(orDash(design.endCondition));

  out.push("");
  out.push("## 胜利条件");
  out.push("");
  out.push(orDash(design.victoryCondition));

  out.push("");
  out.push("## 平局处理");
  out.push("");
  out.push(orDash(design.tieBreaker));

  out.push("");
  out.push("## 完整回合示例");
  out.push("");
  out.push(orDash(sections.turnExample));

  out.push("");
  out.push("## 常见规则问题");
  out.push("");
  if (sections.faq.length === 0) {
    out.push("_暂无常见问题。_");
  } else {
    for (const item of sections.faq) {
      out.push(`**Q：${orDash(item.question)}**`);
      out.push("");
      out.push(`A：${orDash(item.answer)}`);
      out.push("");
    }
  }

  if (sections.glossary.length > 0) {
    out.push("## 术语表");
    out.push("");
    for (const g of sections.glossary) {
      out.push(`- **${orDash(g.term)}**：${orDash(g.definition)}`);
    }
    out.push("");
  }

  out.push("## 设计与平衡备注");
  out.push("");
  if (designNotes.length === 0) {
    out.push("- （无）");
  } else {
    for (const note of designNotes) out.push(`- ${note}`);
  }

  out.push("");
  out.push("## 模拟试玩声明");
  out.push("");
  out.push(
    orDash(
      pickText(
        playtest.disclaimer,
        "本报告中的试玩为 AI 基于规则的假设性推演，并非真人实机测试。",
      ),
    ),
  );

  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/** Remove a leading list marker ("1.", "2)", "-", "•" …) a model may have added. */
export function stripLeadingMarker(s: string): string {
  return s.replace(/^\s*(?:\d+[.)、]|[-*•])\s*/, "").trim();
}

function nonEmpty(v: string | undefined | null): boolean {
  return typeof v === "string" && v.trim().length > 0;
}

function orDash(v: string | undefined | null): string {
  return nonEmpty(v) ? (v as string).trim() : "—";
}

/** Prefer the editor's list; fall back to the design's if the editor left it empty. */
function pick(primary: string[], fallback: string[]): string[] {
  return primary.length > 0 ? primary : fallback;
}

function pickText(primary: string, fallback: string): string {
  return nonEmpty(primary) ? primary : fallback;
}
