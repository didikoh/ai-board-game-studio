import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { makeBalanceReport, makeDesign, makePlaytest, makeRulebookSections } from "./fixtures";
import type { Settings } from "@/lib/providers/settings";
import type { DraftRun, FinalStudioResult, RunControl } from "@/lib/studio/types";

let root: string;
let settingsApi: typeof import("@/app/api/settings/route");
let designApi: typeof import("@/app/api/design/route");
let modelsApi: typeof import("@/app/api/settings/models/route");
let agentsApi: typeof import("@/app/api/settings/agents/route");

beforeAll(async () => {
  // Point both file stores at isolated data before importing the route handlers.
  root = await mkdtemp(path.join(tmpdir(), "studio-workflow-"));
  vi.stubEnv("STUDIO_DATA_DIR", path.join(root, "data"));
  settingsApi = await import("@/app/api/settings/route");
  designApi = await import("@/app/api/design/route");
  modelsApi = await import("@/app/api/settings/models/route");
  agentsApi = await import("@/app/api/settings/agents/route");
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const settings: Settings = {
  providers: [
    { id: "local", kind: "ollama", name: "Local", baseUrl: "http://localhost:11434", model: "creative" },
    {
      id: "api",
      kind: "openai",
      name: "API",
      baseUrl: "https://example.com/v1",
      model: "writer",
      apiKey: "sample-key",
    },
  ],
  defaultProviderId: "api",
  agents: {
    "creative-director": { providerId: "local", model: "" },
    "lead-designer": { providerId: "api", model: "design" },
    "balance-analyst": { providerId: "api", model: "analysis" },
    playtester: { providerId: "local", model: "player" },
  },
};
const request = (endpoint: string, method = "GET", data?: unknown) =>
  new Request("http://localhost:3000/api/" + endpoint, {
    method,
    headers: { "content-type": "application/json", origin: "http://localhost:3000" },
    body: JSON.stringify(data),
  });

const publicMessage = { headline: "h", message: "m", keyPoints: [], questionsForTeam: [], decision: "d" };
const direction = {
  requestSummary: "游戏",
  designGoals: ["轻松"],
  coreExperience: "游戏",
  designPrinciples: ["简单"],
  mustInclude: [],
  mustAvoid: [],
  briefForTeam: "测试",
};

const design = (control: RunControl) => designApi.POST(request("design", "POST", { brief: "猫咪", control }));
const resume = (draft: DraftRun) => ({ sourceId: draft.runId, revision: draft.updatedAt });
async function review(control: RunControl = {}): Promise<DraftRun> {
  const stream = await (await design({ ...control, review: true })).text();
  expect(stream).toContain("event: run_stopped");
  return JSON.parse(stream.split("event: run_stopped\ndata: ")[1]).draft;
}

it("persists settings locally, masks credentials on save and reload and refuses to redirect an existing key", async () => {
  const saved = await settingsApi.PUT(request("settings", "PUT", settings));
  expect(saved.status).toBe(200);
  expect(await saved.text()).not.toContain("sample-key");
  const snapshot = await (await settingsApi.GET(request("settings"))).json();
  expect(snapshot.providers[1].hasKey).toBe(true);
  expect(JSON.stringify(snapshot)).not.toContain("sample-key");

  const mock = vi.fn();
  vi.stubGlobal("fetch", mock);
  snapshot.providers[1].baseUrl = "https://other.example/v1";
  expect((await modelsApi.POST(request("settings/models", "POST", snapshot.providers[1]))).status).toBe(400);
  expect((await settingsApi.PUT(request("settings", "PUT", snapshot))).status).toBe(400);
  expect(mock).not.toHaveBeenCalled();
  const stored = JSON.parse(await readFile(path.join(root, "data/providers.json"), "utf8"));
  expect(stored).toEqual(settings);
});

it("runs mixed providers through SSE, repairs once and records the chosen models without secrets", async () => {
  await settingsApi.PUT(request("settings", "PUT", settings));
  const outputs = [
    { direction },
    null, // first design response needs a repair
    { design: makeDesign() },
    { report: makeBalanceReport() },
    { report: makePlaytest() },
    { design: makeDesign() },
    { report: makeBalanceReport() },
    { rulebook: makeRulebookSections() },
  ];
  const calls: string[] = [];
  const auth: (string | null)[] = [];
  const endpoints: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith("/api/tags"))
        return Response.json({ models: [{ name: "creative" }, { name: "player" }] });
      const data = JSON.parse(String(init.body));
      calls.push(data.model);
      endpoints.push(url);
      auth.push(new Headers(init.headers).get("authorization"));
      const item = outputs.shift();
      const content = item ? JSON.stringify({ ...item, publicMessage }) : "malformed";
      if (url.endsWith("/api/chat")) {
        expect(data.think).toBe(false);
        expect(data.format.type).toBe("object");
        return Response.json({ message: { content }, prompt_eval_count: 15, eval_count: 5 });
      }
      expect(data.messages[0].content).toContain("JSON Schema");
      return Response.json({
        choices: [{ message: { content, reasoning_content: "unused-private-field" } }],
        usage: { prompt_tokens: 60, completion_tokens: 40, cost: 0.001 },
      });
    }),
  );

  const response = await designApi.POST(request("design", "POST", { brief: "猫咪" }));
  const stream = await response.text();
  expect(stream).toContain("event: run_completed");
  expect(stream).not.toMatch(/sample-key|unused-private-field|baseUrl|apiKey/);
  expect(calls).toEqual([
    "creative",
    "design",
    "design",
    "analysis",
    "player",
    "design",
    "analysis",
    "writer",
  ]);
  for (const [i, model] of calls.entries()) {
    const local = ["creative", "player"].includes(model);
    expect(auth[i]).toBe(local ? null : "Bearer sample-key");
    expect(endpoints[i]).toBe(
      local ? "http://localhost:11434/api/chat" : "https://example.com/v1/chat/completions",
    );
  }
  const result = JSON.parse(stream.split("event: run_completed\ndata: ")[1]).result as FinalStudioResult;
  expect(stream.match(/event: usage\n/g)).toHaveLength(8);
  expect(result.usage).toHaveLength(8);
  expect(result.usage?.slice(0, 3)).toMatchObject([
    { agentId: "creative-director", input: 15, output: 5, total: 20, pricing: "local", cost: 0 },
    { phase: "design_v1", total: 100, failed: true, repair: false, cost: 0.001 },
    { phase: "design_v1", total: 100, failed: false, repair: true, pricing: "reported" },
  ]);
  expect(result.usage?.every((call) => call.durationMs > 0)).toBe(true);
  expect(result.agentMessages.map((m) => m.modelLabel)).toEqual([
    "Local · creative",
    "API · design",
    "API · analysis",
    "Local · player",
    "API · design",
    "API · analysis",
    "API · writer",
  ]);
  const file = await readFile(path.join(root, "data/runs", result.runId + ".json"), "utf8");
  expect(file).not.toMatch(/sample-key|unused-private-field|baseUrl|apiKey/);
  expect(JSON.parse(file)).toEqual(result);

  // Reopen only the editor's step. The original run and its charges stay separate.
  vi.mocked(fetch).mockClear();
  outputs.push({ rulebook: makeRulebookSections({ introParagraph: "新开场" }) });
  const fork = await review({ sourceId: result.runId, restartAt: 6 });
  expect(fork.runId).not.toBe(result.runId);
  expect(fork.parentRunId).toBe(result.runId);
  expect(fork.agentMessages.slice(0, 6)).toEqual(
    result.agentMessages.slice(0, 6).map((m) => ({ ...m, reused: true })),
  );
  expect(fork.usage).toMatchObject([{ phase: "rulebook", cost: 0.001 }]);
  expect(fetch).toHaveBeenCalledTimes(1);
  vi.mocked(fetch).mockClear();
  const finished = await (await design(resume(fork))).text();
  expect(fetch).not.toHaveBeenCalled();
  const branch = JSON.parse(finished.split("event: run_completed\ndata: ")[1]).result as FinalStudioResult;
  expect(branch.rulebookMarkdown).toContain("新开场");
  expect(branch.usage).toEqual(fork.usage);
  expect(calls.slice(8)).toEqual(["writer"]);
  expect(await readFile(path.join(root, "data/runs", result.runId + ".json"), "utf8")).toBe(file);
});

const advisor = {
  id: "advisor-416ea66d-68f1-485c-93ed-ad42ff7efc6e",
  enabled: true,
  stage: "concept",
  name: "教学顾问",
  emoji: "📚",
  prompt: "检查新手的学习成本。",
  temperature: 0.35,
  useTemperature: true,
} as const;
const customTeam: Settings = {
  providers: [{ ...settings.providers[1], rates: [{ model: "coach", input: 2, output: 6 }] }],
  defaultProviderId: "api",
  agents: { [advisor.id]: { providerId: "api", model: "coach" } },
  profiles: {
    "creative-director": { name: "策划人", emoji: "🐈", prompt: "以猫的视角设计。", temperature: 0.6 },
  },
  advisors: [
    advisor,
    { ...advisor, id: "advisor-off", name: "停用顾问", enabled: false },
    { ...advisor, id: "advisor-revision", name: "复盘顾问", stage: "revision" },
  ],
};

function completion(output: object) {
  return Response.json({
    choices: [{ message: { content: JSON.stringify({ publicMessage, ...output }) } }],
    usage: { prompt_tokens: 100, completion_tokens: 50 },
  });
}

it("previews the draft advisor with its own prompt, temperature, model and price without saving it", async () => {
  await settingsApi.PUT(request("settings", "PUT", settings));
  const builtins = await (await agentsApi.GET(request("settings/agents"))).json();
  expect(Object.keys(builtins)).toHaveLength(5);
  expect(builtins["creative-director"].prompt.length).toBeGreaterThan(0);
  const mock = vi.fn<typeof fetch>().mockResolvedValueOnce(completion({}));
  vi.stubGlobal("fetch", mock);
  const preview = (id: string) =>
    agentsApi.POST(
      request("settings/agents", "POST", {
        id,
        input: "检查回合结构",
        settings: customTeam,
      }),
    );
  const result = await (await preview(advisor.id)).json();
  expect(result).toMatchObject({
    modelLabel: "API · coach",
    output: { publicMessage },
    usage: [{ total: 150, pricing: "estimated", cost: 0.0005 }],
  });
  expect(JSON.stringify(result)).not.toMatch(/sample-key|baseUrl|apiKey/);
  const sent = JSON.parse(String(mock.mock.calls[0][1]?.body));
  expect(sent).toMatchObject({ model: "coach", temperature: advisor.temperature });
  expect(sent.messages[0].content).toContain(advisor.prompt);
  expect(sent.messages[1].content).toContain("检查回合结构");
  expect((await preview("advisor-off")).status).toBe(400);
  expect(mock).toHaveBeenCalledTimes(1);
  expect((await (await settingsApi.GET(request("settings"))).json()).advisors).toBeUndefined();
});

it("reviews and edits a step, rejects stale drafts, retries a failed advisor and feeds the designer", async () => {
  expect((await settingsApi.PUT(request("settings", "PUT", customTeam))).status).toBe(200);
  const advice = "首轮只开放抽牌";
  const mock = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(completion({ direction }))
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(completion({ publicMessage: { ...publicMessage, decision: advice } }))
    .mockResolvedValueOnce(completion({ design: makeDesign() }));
  vi.stubGlobal("fetch", mock);
  const sent = (index: number) => JSON.parse(String(mock.mock.calls[index][1]?.body));
  const first = await review();
  expect(first.status).toBe("paused");
  expect(first.agentMessages).toMatchObject([{ agentName: "策划人" }]);
  expect(first.plan.map((step) => step.phase)).toEqual([
    "direction",
    "advisor",
    "design_v1",
    "balance_v1",
    "playtest",
    "advisor",
    "design_v2",
    "final_balance",
    "rulebook",
  ]);
  expect(sent(0).messages[0].content).toContain("以猫的视角设计。");
  expect((await design({ ...resume(first), edit: { publicMessage } })).status).toBe(400);
  expect(mock).toHaveBeenCalledTimes(1);

  const edit = { publicMessage, direction: { ...direction, briefForTeam: "只用纸牌" } };
  const instruction = "检查第一次游戏的体验";
  const failed = await review({ ...resume(first), edit, feedback: instruction });
  expect(failed).toMatchObject({ runId: first.runId, status: "failed", agentMessages: [{ edited: true }] });
  expect(failed.error).toContain("429");
  expect(failed.pendingFeedback).toBe(instruction);
  expect(sent(1).messages[1].content).toContain("只用纸牌");
  expect((await design(resume(first))).status).toBe(400);
  expect(mock).toHaveBeenCalledTimes(2);

  const retry = await review(resume(failed));
  expect(retry.status).toBe("paused");
  expect(sent(2).messages[1].content).toContain(instruction);
  expect(retry.agentMessages[1].feedback).toBe(instruction);
  expect(retry.pendingFeedback).toBeUndefined();
  expect(retry.usage).toMatchObject([
    { phase: "direction", failed: false },
    { agentId: advisor.id, failed: true, cost: null, total: null },
    { agentId: advisor.id, failed: false, cost: 0.0005, total: 150 },
  ]);
  const feedback = "加入双人模式";
  const next = await review({ ...resume(retry), feedback });
  expect(next.designV1?.metadata.version).toBe("v1");
  expect(next.usage).toHaveLength(4);
  expect(mock.mock.calls.map((_, i) => sent(i).model)).toEqual(["writer", "coach", "coach", "writer"]);
  const designerInput = sent(3).messages[1].content;
  expect(designerInput).toContain(advice);
  expect(designerInput).toContain("只用纸牌");
  expect(designerInput).toContain(feedback);
  expect(designerInput).not.toContain(instruction);

  // Changing the team later must not make previously recorded advice unusable
  // or send a rerun instruction to a different role at the same index.
  const smallerTeam = { ...customTeam, agents: {}, advisors: [] };
  expect((await settingsApi.PUT(request("settings", "PUT", smallerTeam))).status).toBe(200);
  expect((await design({ ...resume(next), restartAt: 1 })).status).toBe(400);
  mock.mockResolvedValueOnce(completion({ design: makeDesign() }));
  const rerun = await review({ ...resume(next), restartAt: 2 });
  expect(rerun.agentMessages[1].agentId).toBe(advisor.id);
  expect(rerun.agentMessages[2].phase).toBe("design_v1");
  expect(sent(4).messages[1].content).toContain(advice);
  expect(mock).toHaveBeenCalledTimes(5);
});

it("rejects simultaneous resumes and advances the revision even within a single clock tick", async () => {
  await settingsApi.PUT(request("settings", "PUT", customTeam));
  vi.useFakeTimers({ toFake: ["Date"] });
  let finish!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  const mock = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(completion({ direction }))
    .mockReturnValueOnce(pending);
  vi.stubGlobal("fetch", mock);
  const first = await review();
  const control = { ...resume(first), review: true };
  const active = await design(control);
  const duplicate = await design(control);
  finish(completion({}));
  await active.text();
  expect(duplicate.status).toBe(409);
  expect((await design(control)).status).toBe(400);
  expect(mock).toHaveBeenCalledTimes(2);
});
