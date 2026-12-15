import { describe, expect, it } from "vitest";
import {
  balanceAnalystOutputSchema,
  creativeDirectorOutputSchema,
  designRequestSchema,
  gameDesignSchema,
  leadDesignerOutputSchema,
  playtesterOutputSchema,
  rulebookEditorOutputSchema,
} from "@/agents/schemas";
import { makeDesign } from "./fixtures";

describe("designRequestSchema", () => {
  it("accepts a minimal valid request", () => {
    const parsed = designRequestSchema.safeParse({ brief: "设计一个猫咪卡牌游戏" });
    expect(parsed.success).toBe(true);
  });

  it("accepts all optional fields", () => {
    const parsed = designRequestSchema.safeParse({
      brief: "brief",
      playerCount: "2～4",
      durationMinutes: 15,
      complexity: "light",
      gameType: "卡牌游戏",
      specialRequirements: "不能淘汰玩家",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects an empty brief", () => {
    expect(designRequestSchema.safeParse({ brief: "" }).success).toBe(false);
    expect(designRequestSchema.safeParse({}).success).toBe(false);
  });

  it("rejects a brief over the max length", () => {
    const parsed = designRequestSchema.safeParse({ brief: "x".repeat(4001) });
    expect(parsed.success).toBe(false);
  });

  it("rejects an invalid complexity and non-positive duration", () => {
    expect(
      designRequestSchema.safeParse({ brief: "b", complexity: "extreme" }).success,
    ).toBe(false);
    expect(
      designRequestSchema.safeParse({ brief: "b", durationMinutes: 0 }).success,
    ).toBe(false);
    expect(
      designRequestSchema.safeParse({ brief: "b", durationMinutes: -5 }).success,
    ).toBe(false);
  });
});

describe("gameDesignSchema", () => {
  it("parses a complete design", () => {
    expect(gameDesignSchema.safeParse(makeDesign()).success).toBe(true);
  });

  it("applies array defaults when omitted", () => {
    const design = makeDesign();
    const bare = {
      metadata: design.metadata,
      audience: design.audience,
      objective: design.objective,
      endCondition: design.endCondition,
      victoryCondition: design.victoryCondition,
      tieBreaker: design.tieBreaker,
    };
    const parsed = gameDesignSchema.parse(bare);
    expect(parsed.components).toEqual([]);
    expect(parsed.coreLoop).toEqual([]);
    expect(parsed.content).toEqual([]);
  });

  it("rejects a design missing a required scalar", () => {
    const design = makeDesign() as Record<string, unknown>;
    delete design.objective;
    expect(gameDesignSchema.safeParse(design).success).toBe(false);
  });

  it("rejects an invalid component type", () => {
    const design = makeDesign();
    // @ts-expect-error intentionally invalid type
    design.components[0].type = "spaceship";
    expect(gameDesignSchema.safeParse(design).success).toBe(false);
  });
});

describe("agent output schemas", () => {
  it("validates a creative director output", () => {
    const output = {
      publicMessage: {
        headline: "方向确定",
        message: "一个轻量猫咪卡牌游戏。",
        keyPoints: ["轻量", "欢乐"],
        questionsForTeam: [],
        decision: "进入设计阶段。",
      },
      direction: {
        requestSummary: "猫咪抢箱子。",
        designGoals: ["快速上手"],
        coreExperience: "抢占纸箱的欢乐。",
        designPrinciples: ["规则简单"],
        mustInclude: ["纸箱"],
        mustAvoid: ["淘汰玩家"],
        briefForTeam: "设计一个 2-4 人卡牌游戏。",
      },
    };
    expect(creativeDirectorOutputSchema.safeParse(output).success).toBe(true);
  });

  it("validates a lead designer output containing a full design", () => {
    const output = {
      publicMessage: {
        headline: "V1 完成",
        message: "第一版设计已就绪。",
        keyPoints: ["核心循环清晰"],
        questionsForTeam: [],
        decision: "交付审查。",
      },
      design: makeDesign(),
    };
    expect(leadDesignerOutputSchema.safeParse(output).success).toBe(true);
  });

  it("validates balance / playtester / rulebook outputs' public message shape", () => {
    const publicMessage = {
      headline: "h",
      message: "m",
      keyPoints: [],
      questionsForTeam: [],
      decision: "d",
    };
    expect(
      balanceAnalystOutputSchema.safeParse({
        publicMessage,
        report: {
          verdict: "pass",
          summary: "ok",
          issues: [],
          strengths: [],
          requiredChanges: [],
        },
      }).success,
    ).toBe(true);

    expect(
      playtesterOutputSchema.safeParse({
        publicMessage,
        report: {
          disclaimer: "推演",
          playerStrategies: [],
          simulatedRounds: [],
          frictionPoints: [],
          unclearRules: [],
          possibleExploits: [],
          funMoments: [],
          verdict: "promising",
          recommendedChanges: [],
        },
      }).success,
    ).toBe(true);

    expect(
      rulebookEditorOutputSchema.safeParse({
        publicMessage,
        rulebook: {
          introParagraph: "intro",
          objectiveText: "obj",
          setupSteps: [],
          turnExample: "ex",
          faq: [],
          glossary: [],
          designNotes: [],
        },
      }).success,
    ).toBe(true);
  });

  it("rejects an agent output missing its publicMessage", () => {
    expect(
      creativeDirectorOutputSchema.safeParse({ direction: {} }).success,
    ).toBe(false);
  });
});
