import { describe, expect, it } from "vitest";
import { encodeSSE } from "@/lib/studio/event-writer";
import type { StudioEvent } from "@/lib/studio/types";

describe("encodeSSE", () => {
  it("emits an `event:` line, a `data:` line and a trailing blank line", () => {
    const event: StudioEvent = {
      type: "run_started",
      runId: "abc",
      timestamp: "2026-07-09T00:00:00.000Z",
    };
    const frame = encodeSSE(event);
    expect(frame.startsWith("event: run_started\n")).toBe(true);
    expect(frame).toContain("\ndata: {");
    expect(frame.endsWith("\n\n")).toBe(true);
  });

  it("produces a data payload that round-trips back to the event", () => {
    const event: StudioEvent = {
      type: "agent_message",
      agentId: "balance-analyst",
      agentName: "平衡分析师",
      phase: "balance_v1",
      message: {
        headline: "先手优势偏强",
        message: "建议加入补偿。",
        keyPoints: ["先手先占高分箱"],
        questionsForTeam: ["是否给后手补牌？"],
        decision: "在 V2 处理。",
      },
      timestamp: "2026-07-09T00:00:00.000Z",
    };
    const frame = encodeSSE(event);
    const dataLine = frame
      .split("\n")
      .find((line) => line.startsWith("data:"))!
      .slice("data:".length)
      .trim();
    expect(JSON.parse(dataLine)).toEqual(event);
  });

  it("keeps the event type as the SSE event name", () => {
    const frame = encodeSSE({
      type: "run_failed",
      error: "Ollama 离线",
      timestamp: "2026-07-09T00:00:00.000Z",
    });
    expect(frame.split("\n")[0]).toBe("event: run_failed");
  });
});
