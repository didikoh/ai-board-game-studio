import { describe, expect, it } from "vitest";
import { determineRunStatus } from "@/lib/studio/status";
import type { ValidationReport } from "@/lib/studio/types";
import { makeBalanceReport } from "./fixtures";

const passClean: ValidationReport = { passed: true, score: 100, checks: [], warnings: [], errors: [] };
const passWithWarnings: ValidationReport = { passed: true, score: 90, checks: [], warnings: ["注意先手"], errors: [] };
const failed: ValidationReport = { passed: false, score: 50, checks: [], warnings: [], errors: ["缺少胜利条件"] };

describe("determineRunStatus", () => {
  it("returns 'completed' only when validation is clean and final review passes", () => {
    expect(determineRunStatus(passClean, makeBalanceReport({ verdict: "pass" }))).toBe("completed");
  });

  it("returns 'completed_with_warnings' when validation has warnings", () => {
    expect(
      determineRunStatus(passWithWarnings, makeBalanceReport({ verdict: "pass" })),
    ).toBe("completed_with_warnings");
  });

  it("returns 'completed_with_warnings' when validation failed but a result exists", () => {
    expect(determineRunStatus(failed, makeBalanceReport({ verdict: "pass" }))).toBe(
      "completed_with_warnings",
    );
  });

  it("returns 'completed_with_warnings' when the final review is not a clean pass", () => {
    expect(
      determineRunStatus(passClean, makeBalanceReport({ verdict: "pass_with_warnings" })),
    ).toBe("completed_with_warnings");
    expect(
      determineRunStatus(passClean, makeBalanceReport({ verdict: "revise" })),
    ).toBe("completed_with_warnings");
  });

  it("never returns 'failed' (that is reserved for thrown runs)", () => {
    const result = determineRunStatus(failed, makeBalanceReport({ verdict: "revise" }));
    expect(result).not.toBe("failed");
  });
});
