import { afterEach, describe, expect, it, vi } from "vitest";
import { localRequestError } from "@/lib/providers/http";
import {
  initialSettings,
  parseConnection,
  parseSettings,
  publicSettings,
  resolveTeam,
  type Provider,
  type Settings,
} from "@/lib/providers/settings";
import { checkTeam } from "@/lib/providers/status";
import { listModels } from "@/lib/providers/client";
import { AGENT_IDS } from "@/lib/studio/types";

const local: Provider = {
  id: "local",
  name: "Local",
  kind: "ollama",
  baseUrl: "http://localhost:11434",
  model: "small",
};
const cloud: Provider = {
  id: "cloud",
  name: "Cloud",
  kind: "openai",
  baseUrl: "https://example.com/v1",
  model: "big",
  apiKey: "sample-key",
};
const base: Settings = { providers: [local, cloud], defaultProviderId: "cloud", agents: {} };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("provider configuration", () => {
  it("defaults all five agents to the environment until the first save", () => {
    vi.stubEnv("OLLAMA_MODEL", "installed:latest");
    vi.stubEnv("OLLAMA_BASE_URL", "http://localhost:11434/");
    const team = resolveTeam(initialSettings());
    expect(Object.keys(team)).toEqual([...AGENT_IDS]);
    for (const target of Object.values(team)) {
      expect(target.model).toBe("installed:latest");
      expect(target.baseUrl).toBe(local.baseUrl);
    }
  });

  it("assigns roles independently, with provider-level fallback", () => {
    const team = resolveTeam(
      parseSettings({
        ...base,
        agents: {
          playtester: { providerId: "local", model: "" },
          "lead-designer": { providerId: "cloud", model: "reasoning" },
        },
      }),
    );
    expect(team.playtester).toEqual(local);
    expect(team["lead-designer"].model).toBe("reasoning");
    expect(team["balance-analyst"].model).toBe("big");
    expect(team["rulebook-editor"].apiKey).toBe(cloud.apiKey);
  });

  it("rejects duplicate IDs, missing defaults, broken assignments and unknown agents", () => {
    expect(() => parseSettings({ ...base, providers: [cloud, cloud] })).toThrow();
    expect(() => parseSettings({ ...base, defaultProviderId: "missing" })).toThrow();
    for (const agent of ["playtester", "unknown"]) {
      expect(() =>
        parseSettings({ ...base, agents: { [agent]: { providerId: "missing", model: "" } } }),
      ).toThrow();
    }
  });

  it("redacts keys and only reuses credentials for the same id, kind and URL", () => {
    const masked = publicSettings(base);
    const saved = masked.providers[1];
    expect(JSON.stringify(masked)).not.toContain("sample-key");
    expect(saved.hasKey).toBe(true);
    expect(parseSettings(masked, base).providers[1]).toEqual(cloud);
    expect(parseConnection({ ...saved, model: "", baseUrl: cloud.baseUrl + "/" }, base).apiKey).toBe(
      cloud.apiKey,
    );
    expect(parseConnection({ ...saved, apiKey: "updated" }, base).apiKey).toBe("updated");
    expect(parseConnection({ ...saved, kind: "ollama" }, base).apiKey).toBeUndefined();
    expect(() => parseConnection({ ...saved, id: "new" }, base)).toThrow(/API Key/);
    expect(() => parseConnection({ ...saved, baseUrl: "https://other.example/v1" }, base)).toThrow(/API Key/);
    expect(() => parseConnection({ ...saved, baseUrl: cloud.baseUrl + "/other" }, base)).toThrow(/API Key/);
  });

  it("supports keyless local compatible APIs and disallows insecure remote keys or embedded credentials", () => {
    const lm = { ...cloud, baseUrl: "http://127.0.0.1:1234/v1", apiKey: "" };
    expect(parseConnection(lm, base).apiKey).toBeUndefined();
    for (const baseUrl of [
      "http://example.com",
      "https://x:y@example.com",
      "https://example.com?key=value",
      "file:///example",
    ]) {
      expect(() => parseConnection({ ...cloud, baseUrl }, base)).toThrow();
    }
  });

  it("restricts changes to same-origin JSON on loopback", () => {
    function check(host: string, origin: string, mime = "application/json") {
      return localRequestError(
        new Request(`http://${host}/api/settings`, {
          method: "PUT",
          headers: { host, origin, "content-type": mime },
        }),
      );
    }
    expect(check("127.0.0.1:3000", "http://127.0.0.1:3000")).toBeNull();
    expect(check("localhost:3000", "https://other.example")?.status).toBe(403);
    expect(check("example.com", "http://example.com")?.status).toBe(403);
    expect(check("localhost", "http://localhost", "text/plain")?.status).toBe(415);
  });
});

describe("model lists and preflight checks", () => {
  it("skips unused Ollama and never pings cloud accounts at startup", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await checkTeam(resolveTeam(base))).ready).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("checks each assigned tag with one request per Ollama server", async () => {
    const fetchMock = vi.fn(async () => Response.json({ models: [{ name: "small" }] }));
    vi.stubGlobal("fetch", fetchMock);
    const team = resolveTeam({ ...base, defaultProviderId: local.id });
    team.playtester.model = "missing";
    const status = await checkTeam(team);
    expect(status.ready).toBe(false);
    expect(status.message).toContain("模拟试玩员");
    expect(status.message).toContain("missing");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reads a compatible list and never exposes upstream errors or authorization headers", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: [{ id: "b" }, { id: "a" }, { id: "a" }] }))
      .mockResolvedValueOnce(new Response("sample-key", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await listModels(cloud)).toEqual(["a", "b"]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://example.com/v1/models");
    expect(init.headers.get("Authorization")).toBe("Bearer sample-key");
    expect(init.redirect).toBe("error");
    await expect(listModels(cloud)).rejects.toThrow(/^HTTP 401 · API Key 无效或已过期。$/);
  });
});
