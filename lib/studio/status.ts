import type { BalanceReport } from "@/agents/schemas";
import type { RunStatus, ValidationReport } from "./types";

/**
 * Decide the terminal status of a completed run.
 *
 * A run that produced a full result is never "failed" — that status is reserved
 * for runs that threw before finishing (Ollama down, unrecoverable JSON, etc.),
 * and is set by the orchestrator's catch block. Here we only distinguish a clean
 * completion from one that finished but carries warnings.
 */
export function determineRunStatus(
  validation: ValidationReport,
  finalReview: BalanceReport,
): Extract<RunStatus, "completed" | "completed_with_warnings"> {
  const clean = validation.passed && validation.warnings.length === 0 && finalReview.verdict === "pass";
  return clean ? "completed" : "completed_with_warnings";
}
