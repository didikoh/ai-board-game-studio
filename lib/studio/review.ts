import type { StoredRun, StudioAgentMessage } from "./types";

/** Rebuild the structured answer from the artifacts without storing duplicate designs. */
export function stepOutput(run: StoredRun, entry: StudioAgentMessage) {
  const publicMessage = entry.message;
  switch (entry.phase) {
    case "direction":
      return { publicMessage, direction: run.direction };
    case "design_v1":
      return { publicMessage, design: run.designV1 };
    case "design_v2":
      return { publicMessage, design: run.designV2 };
    case "balance_v1":
      return { publicMessage, report: run.balanceV1 };
    case "playtest":
      return { publicMessage, report: run.playtest };
    case "final_balance":
      return { publicMessage, report: run.finalBalanceReview };
    case "rulebook":
      return { publicMessage, rulebook: run.rulebook };
    default:
      return { publicMessage };
  }
}
