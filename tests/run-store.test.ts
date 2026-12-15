import { describe, expect, it } from "vitest";
import { isValidRunId, summarizeRun } from "@/lib/studio/run-store";
import { validateGameDesign } from "@/lib/studio/validators";
import type { FinalStudioResult } from "@/lib/studio/types";
import { makeBalanceReport, makeDesign, makePlaytest } from "./fixtures";

describe("isValidRunId (path-traversal guard)", () => {
  it("accepts a real UUID", () => {
    expect(isValidRunId("11111111-1111-4111-8111-111111111111")).toBe(true);
  });

  it("rejects traversal / non-UUID ids", () => {
    for (const bad of ["../../etc/passwd", "foo/bar", "abc", "", "..", "id.json", "a b"]) {
      expect(isValidRunId(bad)).toBe(false);
    }
  });
});

describe("summarizeRun", () => {
  it("derives the summary from designV2 and the validation report", () => {
    const design = makeDesign();
    const result: FinalStudioResult = {
      runId: "11111111-1111-4111-8111-111111111111",
      status: "completed_with_warnings",
      request: { brief: "猫咪抢纸箱" },
      direction: {
        requestSummary: "",
        designGoals: [],
        coreExperience: "",
        designPrinciples: [],
        mustInclude: [],
        mustAvoid: [],
        briefForTeam: "",
      },
      designV1: design,
      balanceV1: makeBalanceReport(),
      playtest: makePlaytest(),
      designV2: design,
      validation: validateGameDesign(design),
      finalBalanceReview: makeBalanceReport(),
      rulebookMarkdown: "# 猫爪争箱记",
      agentMessages: [],
      createdAt: "2026-07-09T00:00:00.000Z",
      completedAt: "2026-07-09T00:03:00.000Z",
    };

    const summary = summarizeRun(result);
    expect(summary.runId).toBe(result.runId);
    expect(summary.title).toBe(design.metadata.title);
    expect(summary.minPlayers).toBe(2);
    expect(summary.maxPlayers).toBe(4);
    expect(summary.estimatedMinutes).toBe(15);
    expect(summary.complexity).toBe("light");
    expect(summary.status).toBe("completed_with_warnings");
    expect(summary.score).toBe(100);
    expect(summary.brief).toBe("猫咪抢纸箱");
    expect(summary.requestCount).toBeUndefined();
    expect(summarizeRun({ ...result, usage: [], parentRunId: "parent" })).toMatchObject({
      parentRunId: "parent",
      requestCount: 0,
    });
  });
});
