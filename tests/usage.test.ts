import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { generateStructured } from "@/lib/providers/generate-structured";
import type { Provider } from "@/lib/providers/settings";
import type { CallUsage } from "@/lib/studio/types";
import { groupedUsage, readMeter, summarizeUsage, type Attempt } from "@/lib/studio/usage";

const local: Provider = {
  id: "local",
  name: "Ollama",
  kind: "ollama",
  model: "qwen:7b",
  baseUrl: "http://127.0.0.1:11434",
};
const api: Provider = {
  id: "api",
  name: "API",
  kind: "openai",
  model: "a",
  baseUrl: "https://example.com/v1",
  rates: [{ model: "a", input: 1.5, output: 4 }],
};
const counts = { prompt_tokens: 1000, completion_tokens: 500 };

describe("provider token and cost accounting", () => {
  it("sums Ollama counts and respects explicit local rates", () => {
    const raw = { prompt_eval_count: 500, eval_count: 200 };
    expect(readMeter(local, raw)).toEqual({ input: 500, output: 200, total: 700, cost: 0, pricing: "local" });
    const rates = [{ model: local.model, input: 2, output: 10 }];
    expect(readMeter({ ...local, rates }, raw)).toMatchObject({ cost: 0.003, pricing: "estimated" });
  });

  it("does not treat remote or cloud-backed Ollama models as free", () => {
    for (const meter of [
      readMeter({ ...local, model: "qwen:7b-cloud" }),
      readMeter({ ...local, model: "qwen:cloud" }),
      readMeter(local, { remote_host: "https://example.com" }),
      readMeter({ ...local, baseUrl: "https://example.com" }),
    ]) {
      expect(meter).toMatchObject({ cost: null, pricing: "unknown" });
    }
  });

  it("prioritizes provider totals and reported USD fees, including explicit zero", () => {
    const usage = { ...counts, total_tokens: 1510, cost: 0.009 };
    expect(readMeter(api, { usage })).toEqual({
      input: 1000,
      output: 500,
      total: 1510,
      cost: 0.009,
      pricing: "reported",
    });
    expect(readMeter(api, { usage: { cost: 0, currency: "usd" } })).toMatchObject({
      total: null,
      cost: 0,
      pricing: "reported",
    });
  });

  it("estimates USD per million tokens only for the exact model and ignores foreign amounts", () => {
    const raw = { usage: { ...counts, cost: 1, currency: "EUR" } };
    expect(readMeter(api, raw)).toMatchObject({ total: 1500, cost: 0.0035, pricing: "estimated" });
    expect(readMeter({ ...api, model: "b" }, raw)).toMatchObject({ cost: null, pricing: "unknown" });
    expect(readMeter({ ...api, model: "b" }, { currency: "CNY", usage: { cost: 1 } })).toMatchObject({
      cost: null,
      pricing: "unknown",
    });
  });

  it("keeps missing and invalid amounts unknown while preserving valid zeroes and reported totals", () => {
    const invalid = { prompt_tokens: -1, completion_tokens: 1.5, total_tokens: "2", cost: Infinity };
    expect(readMeter(api, { usage: invalid })).toEqual({
      input: null,
      output: null,
      total: null,
      cost: null,
      pricing: "unknown",
    });
    expect(readMeter(api, { usage: { total_tokens: 7, completion_tokens: 0 } })).toEqual({
      input: null,
      output: 0,
      total: 7,
      cost: null,
      pricing: "unknown",
    });
  });
});

describe("attempt history", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const options = { system: "s", user: "u", schema: z.object({ ok: z.boolean() }), temperature: 0.3 };

  it("meters failed JSON and its repair separately, including both request durations", async () => {
    const answer = (content: string) =>
      Response.json({
        message: { content },
        prompt_eval_count: 42,
        eval_count: 8,
      });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(answer("bad")).mockResolvedValueOnce(answer('{"ok":true}')),
    );
    const calls: Attempt[] = [];
    await generateStructured({ ...options, provider: local, onUsage: (c) => calls.push(c) });
    expect(calls).toMatchObject([
      { repair: false, failed: true, total: 50 },
      { repair: true, failed: false, total: 50 },
    ]);
    for (const c of calls) expect(c.durationMs).toBeGreaterThanOrEqual(1);
    expect(summarizeUsage(calls)).toMatchObject({
      total: { value: 100, partial: false },
      cost: { value: 0, partial: false },
      failures: 1,
      repairs: 1,
      durationMs: calls[0].durationMs + calls[1].durationMs,
    });
  });

  it("preserves usage for a malformed completion and marks an unmetered retry as partial", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ choices: [], usage: counts }))
        .mockResolvedValueOnce(new Response(null, { status: 429 })),
    );
    const calls: Attempt[] = [];
    const run = () => generateStructured({ ...options, provider: api, onUsage: (c) => calls.push(c) });
    await expect(run()).rejects.toThrow(/Chat Completions/);
    await expect(run()).rejects.toThrow(/429/);
    expect(summarizeUsage(calls)).toMatchObject({
      total: { value: 1500, partial: true },
      cost: { value: 0.0035, partial: true },
      estimated: true,
      failures: 2,
      repairs: 0,
    });
    expect(summarizeUsage([calls[1]]).cost.value).toBeNull();
  });

  it("groups repeated phases by member ID across model changes, keeping advisors distinct", () => {
    const first: CallUsage = {
      ...readMeter(api, { usage: counts }),
      agentId: "lead-designer",
      agentName: "原名",
      phase: "design_v1",
      modelLabel: "API",
      durationMs: 100,
      failed: false,
      repair: false,
    };
    const advisor: CallUsage = { ...first, agentId: "advisor-first", phase: "advisor" };
    const second: CallUsage = {
      ...first,
      ...readMeter(local, { prompt_eval_count: 80, eval_count: 20 }),
      agentName: "新名",
      phase: "design_v2",
      modelLabel: "Ollama",
      durationMs: 200,
    };
    const groups = groupedUsage([first, advisor, second]);
    expect(groups).toEqual([[first, second], [advisor]]);
    expect(summarizeUsage(groups[0])).toMatchObject({
      input: { value: 1080 },
      output: { value: 520 },
      total: { value: 1600 },
      durationMs: 300,
    });
  });
});
