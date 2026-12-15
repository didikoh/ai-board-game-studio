import { describe, expect, it } from "vitest";
import { validateGameDesign } from "@/lib/studio/validators";
import { makeBalanceReport, makeDesign } from "./fixtures";

describe("validateGameDesign", () => {
  it("passes a complete, valid design with a perfect score", () => {
    const report = validateGameDesign(makeDesign());
    expect(report.passed).toBe(true);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(report.score).toBe(100);
  });

  it("is deterministic (same input → same score)", () => {
    const a = validateGameDesign(makeDesign());
    const b = validateGameDesign(makeDesign());
    expect(a.score).toBe(b.score);
    expect(a.checks.length).toBe(b.checks.length);
  });

  it("flags duplicate component ids", () => {
    const design = makeDesign();
    design.components[1].id = design.components[0].id;
    const report = validateGameDesign(design);
    expect(report.passed).toBe(false);
    expect(report.checks.find((c) => c.id === "component-ids-unique")?.passed).toBe(false);
    expect(report.score).toBeLessThan(100);
  });

  it("flags duplicate action / content / resource ids", () => {
    const design = makeDesign();
    design.actions[1].id = design.actions[0].id;
    const report = validateGameDesign(design);
    expect(report.checks.find((c) => c.id === "action-ids-unique")?.passed).toBe(false);
    expect(report.passed).toBe(false);
  });

  it("flags duplicate turn order", () => {
    const design = makeDesign();
    design.turnStructure[1].order = design.turnStructure[0].order;
    const report = validateGameDesign(design);
    expect(report.checks.find((c) => c.id === "turn-order-unique")?.passed).toBe(false);
    expect(report.passed).toBe(false);
  });

  it("flags invalid player counts", () => {
    const zeroMin = validateGameDesign(
      makeDesign({ audience: { minPlayers: 0, maxPlayers: 4, estimatedMinutes: 15, complexity: "light" } }),
    );
    expect(zeroMin.checks.find((c) => c.id === "min-players-positive")?.passed).toBe(false);

    const maxLtMin = validateGameDesign(
      makeDesign({ audience: { minPlayers: 4, maxPlayers: 2, estimatedMinutes: 15, complexity: "light" } }),
    );
    expect(maxLtMin.checks.find((c) => c.id === "max-players-valid")?.passed).toBe(false);
  });

  it("flags a non-positive duration", () => {
    const report = validateGameDesign(
      makeDesign({ audience: { minPlayers: 2, maxPlayers: 4, estimatedMinutes: 0, complexity: "light" } }),
    );
    expect(report.checks.find((c) => c.id === "duration-positive")?.passed).toBe(false);
    expect(report.passed).toBe(false);
  });

  it("flags an empty victory condition", () => {
    const report = validateGameDesign(makeDesign({ victoryCondition: "   " }));
    expect(report.checks.find((c) => c.id === "victory-condition-exists")?.passed).toBe(false);
    expect(report.passed).toBe(false);
    expect(report.errors.length).toBeGreaterThan(0);
  });

  it("flags negative quantities", () => {
    const design = makeDesign();
    design.components[0].quantity = -3;
    const report = validateGameDesign(design);
    expect(report.checks.find((c) => c.id === "quantities-non-negative")?.passed).toBe(false);
  });

  it("adds a warning (not an error) when V1 had high-severity issues", () => {
    const balanceV1 = makeBalanceReport({
      verdict: "revise",
      issues: [
        {
          id: "iss-1",
          severity: "high",
          category: "first_player_advantage",
          description: "先手优势过强",
          evidence: "先手总是先占高分箱",
          recommendation: "给后手补偿",
        },
      ],
    });
    const report = validateGameDesign(makeDesign(), balanceV1);
    // Still structurally valid — the high issue is a warning, not an error.
    expect(report.passed).toBe(true);
    expect(report.warnings.length).toBeGreaterThan(0);
    expect(report.score).toBeLessThan(100);
    expect(report.checks.find((c) => c.id === "high-issues-resolved")?.passed).toBe(false);
  });

  it("keeps the score within 0..100", () => {
    const broken = makeDesign({
      metadata: { title: "", tagline: "", theme: "", version: "v2" },
      objective: "",
      endCondition: "",
      victoryCondition: "",
      tieBreaker: "",
      setup: [],
      turnStructure: [],
      coreLoop: [],
      experienceGoals: [],
      components: [],
      actions: [],
    });
    const report = validateGameDesign(broken);
    expect(report.score).toBeGreaterThanOrEqual(0);
    expect(report.score).toBeLessThanOrEqual(100);
    expect(report.passed).toBe(false);
  });
});
