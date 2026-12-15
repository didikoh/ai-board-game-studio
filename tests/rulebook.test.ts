import { describe, expect, it } from "vitest";
import { buildRulebookMarkdown } from "@/lib/studio/rulebook";
import { makeDesign, makePlaytest, makeRulebookSections } from "./fixtures";

describe("buildRulebookMarkdown", () => {
  const md = buildRulebookMarkdown(makeDesign(), makeRulebookSections(), makePlaytest());

  it("includes the title and every required section heading", () => {
    expect(md).toContain("# 猫爪争箱记");
    for (const heading of [
      "## 游戏信息",
      "## 游戏目标",
      "## 游戏组件",
      "## 游戏设置",
      "## 回合结构",
      "## 玩家行动",
      "## 游戏结束",
      "## 胜利条件",
      "## 平局处理",
      "## 完整回合示例",
      "## 常见规则问题",
      "## 设计与平衡备注",
      "## 模拟试玩声明",
    ]) {
      expect(md).toContain(heading);
    }
  });

  it("carries the playtest disclaimer into the rulebook", () => {
    expect(md).toContain("假设性推演");
  });

  it("never leaks internal artifacts (no JSON / system prompt markers)", () => {
    expect(md).not.toContain("publicMessage");
    expect(md).not.toContain("systemPrompt");
    expect(md).not.toContain("```json");
  });

  it("does not double-number setup steps the model already numbered", () => {
    const numbered = buildRulebookMarkdown(
      makeDesign(),
      makeRulebookSections({ setupSteps: ["1. 洗牌", "2. 发牌"] }),
      makePlaytest(),
    );
    expect(numbered).toContain("1. 洗牌");
    expect(numbered).toContain("2. 发牌");
    expect(numbered).not.toContain("1. 1.");
    expect(numbered).not.toContain("2. 2.");
  });

  it("falls back gracefully on empty sections", () => {
    const empty = buildRulebookMarkdown(
      makeDesign({ components: [], setup: [], turnStructure: [], actions: [], content: [] }),
      makeRulebookSections({ setupSteps: [], faq: [], designNotes: [] }),
      makePlaytest({ disclaimer: "" }),
    );
    expect(empty).toContain("## 游戏组件");
    expect(empty.trim().length).toBeGreaterThan(0);
  });
});
